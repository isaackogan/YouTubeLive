type ErrorHandler = { handleError: (err: Error, info: string) => void };

/**
 * Report a method's failure through the instance's error handler before rethrowing it
 *
 * @param errMsg What failed, in words; passed to the handler as `info`
 */
export function HandleError(errMsg: string) {

    return function (
        _target: object,
        _propertyKey: string | symbol,
        descriptor: PropertyDescriptor
    ): PropertyDescriptor {

        const originalMethod = descriptor.value as (...args: any[]) => any;

        descriptor.value = function (this: ErrorHandler, ...args: any[]) {
            try {
                const result = originalMethod.apply(this, args);
                if (result instanceof Promise) {
                    return result.catch((err: Error) => {
                        this.handleError(err, errMsg);
                        throw err;
                    });
                }
                return result;
            } catch (err) {
                this.handleError(err as Error, errMsg);
                throw err;
            }
        };

        return descriptor;
    };
}
