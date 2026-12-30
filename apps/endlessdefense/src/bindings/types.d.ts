/**
* Error Enum: Error
*/
export declare const Error: {
    /**
     * The counter is away on a session.
     */
    1: {
        message: string;
    };
    2: {
        message: string;
    };
    3: {
        message: string;
    };
    /**
     * The owner has not chosen a session yet.
     */
    4: {
        message: string;
    };
    5: {
        message: string;
    };
};
/**
 * Struct: Count
 */
export interface Count {
    commits: bigint;
    difficulty: bigint;
    finished: bigint;
    gold: bigint;
    kills: bigint;
    leaked: bigint;
    lives: bigint;
    started: bigint;
    total: bigint;
    towers: bigint;
    wave: bigint;
}
