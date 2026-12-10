import assert from 'node:assert/strict';
import { mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const docsRoot = fileURLToPath(new URL('../', import.meta.url));
const root = path.resolve(docsRoot, '..');
const contentRoot = path.join(docsRoot, 'src/content/docs');

async function filesIn(directory, extension) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries.map(async (entry) => {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) {
            if (entry.name === 'api') return [];
            return filesIn(file, extension);
        }
        return entry.name.endsWith(extension) ? [file] : [];
    }));
    return files.flat().sort();
}

const pages = await Promise.all((await filesIn(contentRoot, '.md')).map(async (file) => ({
    file, text: await readFile(file, 'utf8'),
})));
const prose = pages.map(({ text }) => text).join('\n');
assert(!/discord\.(com|gg)/i.test(prose), 'Published pages must not reference Discord.');

function page(suffix) {
    const found = pages.find(({ file }) => file.endsWith(suffix));
    assert(found, `Missing documentation page: ${suffix}`);
    return found.text;
}

function sourceFile(relativePath) {
    return readFile(path.join(root, relativePath), 'utf8').then((text) =>
        ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true));
}

// Every event: named somewhere in the docs, and listed in the catalog with its listener string and payload type.
const eventSource = await sourceFile('src/types/events.ts');
const catalog = page('/events/index.md');
const handlers = eventSource.statements.find((node) => ts.isTypeAliasDeclaration(node) && node.name.text === 'ClientEventMap');
let eventCount = 0;
for (const statement of eventSource.statements) {
    if (!ts.isEnumDeclaration(statement) || !['ChatEvent', 'ControlEvent'].includes(statement.name.text)) continue;
    for (const member of statement.members) {
        const name = `${statement.name.text}.${member.name.getText(eventSource)}`;
        const alias = member.initializer.text;
        assert(prose.includes(`\`${name}\``), `Missing event documentation: ${name}`);
        assert(catalog.includes(`| \`${name}\` | \`${alias}\` |`), `Event alias is stale: ${name}`);

        const property = handlers.type.members.find((node) => node.name?.getText(eventSource) === `[${name}]`);
        assert(property, `Event has no handler in ClientEventMap: ${name}`);
        const parameter = ts.isFunctionTypeNode(property.type) ? property.type.parameters[0] : undefined;
        if (parameter && ts.isTypeReferenceNode(parameter.type) && !parameter.type.typeArguments) {
            const payload = parameter.type.getText(eventSource);
            assert(catalog.includes(`| \`${name}\` | \`${alias}\` | \`${payload}\` |`), `Event payload is stale: ${name}`);
        }
        eventCount++;
    }
}

// Every chat item and chat action the client sorts into an event is named where its event is described.
let rendererCount = 0;
for (const statement of eventSource.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
        if (!['ChatItemEventMap', 'ChatActionEventMap'].includes(declaration.name.getText(eventSource))) continue;
        let object = declaration.initializer;
        while (ts.isSatisfiesExpression(object) || ts.isAsExpression(object)) object = object.expression;
        for (const property of object.properties) {
            const renderer = property.name.getText(eventSource);
            assert(prose.includes(`\`${renderer}\``), `Missing chat item or action: ${renderer}`);
            rendererCount++;
        }
    }
}

const optionsSource = await sourceFile('src/types/client.ts');
const documentedOptions = page('/configuration/options.md');
const options = new Set();
for (const statement of optionsSource.statements) {
    if (!ts.isTypeAliasDeclaration(statement) || statement.name.text !== 'YouTubeLiveConnectionOptions') continue;
    function visit(node) {
        // Deprecated options stay in the types so existing code compiles, but are left out of the docs.
        if (ts.isPropertySignature(node) && !ts.getJSDocDeprecatedTag(node)) options.add(node.name.getText(optionsSource));
        ts.forEachChild(node, visit);
    }
    visit(statement.type);
}
assert(options.size > 0, 'Found no connection options in src/types/client.ts.');
for (const option of options) {
    assert(documentedOptions.includes(`\`${option}\``), `Missing connection option: ${option}`);
}

const routeSource = await sourceFile('src/lib/web/routes/registry.ts');
const routeDocs = page('/advanced/routes.md');
let routeCount = 0;
for (const statement of routeSource.statements) {
    if (!ts.isTypeAliasDeclaration(statement) || statement.name.text !== 'RouteRegistry') continue;
    for (const member of statement.type.members) {
        const route = member.name.getText(routeSource);
        assert(routeDocs.includes(`| \`${route}\` |`), `A RouteConfig member is undocumented: ${route}`);
        routeCount++;
    }
}
assert(routeCount > 0, 'Found no routes in RouteConfig.');

const clientSource = await sourceFile('src/lib/client/index.ts');
let memberCount = 0;
for (const statement of clientSource.statements) {
    if (!ts.isClassDeclaration(statement) || statement.name?.text !== 'YouTubeLiveConnection') continue;
    for (const member of statement.members) {
        if (!member.name || member.modifiers?.some(({ kind }) => [ts.SyntaxKind.PrivateKeyword, ts.SyntaxKind.ProtectedKeyword].includes(kind))) continue;
        assert(prose.includes(`\`${member.name.getText(clientSource)}`), `Missing public client member: ${member.name.getText(clientSource)}`);
        memberCount++;
    }
}
assert(memberCount > 0, 'Found no public members on YouTubeLiveConnection.');

const errorSource = await sourceFile('src/types/errors.ts');
const troubleshooting = page('/troubleshooting.md');
let errorCount = 0;
for (const statement of errorSource.statements) {
    if (!ts.isClassDeclaration(statement) || !statement.modifiers?.some(({ kind }) => kind === ts.SyntaxKind.ExportKeyword)) continue;
    assert(troubleshooting.includes(`\`${statement.name.text}\``), `Missing error in troubleshooting: ${statement.name.text}`);
    errorCount++;
}

const envDocs = page('/configuration/environment.md');
const envNames = new Set();
for (const file of await filesIn(path.join(root, 'src'), '.ts')) {
    const text = await readFile(file, 'utf8');
    for (const match of text.matchAll(/process\.env\.([A-Z][A-Z0-9_]*)/g)) envNames.add(match[1]);
}
for (const name of envNames) assert(envDocs.includes(`\`${name}\``), `Missing environment variable: ${name}`);

// Compile standalone examples in the documentation site without making network requests.
const temporaryRoot = path.join(docsRoot, '.astro', 'examples');
await rm(temporaryRoot, { recursive: true, force: true });
await mkdir(temporaryRoot, { recursive: true });
const snippets = [];
try {
    const sources = [...pages, { file: path.join(root, 'README.md'), text: await readFile(path.join(root, 'README.md'), 'utf8') }];
    for (const source of sources) {
        let index = 0;
        for (const match of source.text.matchAll(/^```(?:ts|typescript)\s*\n([\s\S]*?)^```/gm)) {
            const relative = path.relative(root, source.file);
            const file = path.join(temporaryRoot, `${snippets.length}.mts`);
            await writeFile(file, `${match[1]}\nexport {};\n`);
            snippets.push({ file, label: `${relative}, example ${++index}` });
        }
    }
    const configPath = path.join(root, 'tsconfig.json');
    const { config, error } = ts.readConfigFile(configPath, ts.sys.readFile);
    assert(!error, 'Cannot read the library tsconfig.');
    const { options: compilerOptions } = ts.parseJsonConfigFileContent(config, ts.sys, root);
    const program = ts.createProgram(snippets.map(({ file }) => file), {
        ...compilerOptions,
        noEmit: true,
        rootDir: root,
        baseUrl: root,
        paths: { ...compilerOptions.paths, 'youtube-live': ['src/index.ts'] },
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    if (diagnostics.length) {
        const labels = new Map(snippets.map(({ file, label }) => [file, label]));
        const host = {
            getCanonicalFileName: (file) => labels.get(file) ?? file,
            getCurrentDirectory: () => root,
            getNewLine: () => '\n',
        };
        console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, host));
        process.exitCode = 1;
    } else {
        console.log(`Checked ${pages.length} pages, ${eventCount} events, ${rendererCount} chat items and actions, ${options.size} connection options, ${routeCount} routes, ${memberCount} client members, ${errorCount} errors, ${envNames.size} environment variables, and ${snippets.length} TypeScript examples.`);
    }
} finally {
    await rm(temporaryRoot, { recursive: true, force: true });
}
