import { Count } from './types.js';
import { Result, AssembledTransaction, Client as ContractClient, ClientOptions as ContractClientOptions, MethodOptions, ExternalExecutableRef } from '@stellar/stellar-sdk/contract';
import { Address } from '@stellar/stellar-sdk';
export interface Client {
    count(args: {
        user: string | Address;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<bigint, Error>>>;
    /**
     * The record on Stellar: the last committed one while on a session.
     */
    record(args: {
        user: string | Address;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<Count, Error>>>;
    /**
     * Hands the counter to a session, where `player` may add to it.
     */
    delegate(args: {
        user: string | Address;
        player: Uint8Array;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<bigint, Error>>>;
    rollback(args: {
        user: string | Address;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<bigint, Error>>>;
    increment(args: {
        user: string | Address;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<bigint, Error>>>;
    high_score(options?: MethodOptions): Promise<AssembledTransaction<bigint>>;
    /**
     * The rule that Stellar holds a session to: a count never goes down.
     */
    flyby_check(args: {
        key: Uint8Array;
        old: Uint8Array;
        new: Uint8Array;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, Error>>>;
    /**
     * Chooses where counters go. Not up to the user: whoever runs the session
     * decides what the counters and the high score become.
     */
    set_session(args: {
        operator: number;
        engine_app: Uint8Array;
    }, options?: MethodOptions): Promise<AssembledTransaction<void>>;
    flyby_action(args: {
        app: string | Address;
        data: Uint8Array;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, Error>>>;
    flyby_undelegate(args: {
        key: Uint8Array;
        state: Uint8Array;
    }, options?: MethodOptions): Promise<AssembledTransaction<Result<null, Error>>>;
    request_undelegation(args: {
        user: string | Address;
    }, options?: MethodOptions): Promise<AssembledTransaction<number>>;
}
export declare class Client extends ContractClient {
    readonly options: ContractClientOptions;
    constructor(options: ContractClientOptions);
    static deploy<T = Client>(args: {
        hub: string | Address;
        owner: string | Address;
    }, options: MethodOptions & Omit<ContractClientOptions, 'contractId'> & {
        salt?: Uint8Array;
        address?: string;
    } & ({
        wasmHash: Uint8Array | string;
        format?: "hex" | "base64";
        externalRef?: never;
    } | {
        externalRef: ExternalExecutableRef;
        wasmHash?: never;
        format?: never;
    })): Promise<AssembledTransaction<T>>;
    readonly fromJson: {
        count: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        record: (json: string) => AssembledTransaction<Result<Count, Error>>;
        delegate: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        rollback: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        increment: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        high_score: (json: string) => AssembledTransaction<bigint>;
        flyby_check: (json: string) => AssembledTransaction<Result<null, Error>>;
        set_session: (json: string) => AssembledTransaction<void>;
        flyby_action: (json: string) => AssembledTransaction<Result<null, Error>>;
        flyby_undelegate: (json: string) => AssembledTransaction<Result<null, Error>>;
        request_undelegation: (json: string) => AssembledTransaction<number>;
    };
    /** @deprecated Use fromJson instead. */
    readonly fromJSON: {
        count: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        record: (json: string) => AssembledTransaction<Result<Count, Error>>;
        delegate: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        rollback: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        increment: (json: string) => AssembledTransaction<Result<bigint, Error>>;
        high_score: (json: string) => AssembledTransaction<bigint>;
        flyby_check: (json: string) => AssembledTransaction<Result<null, Error>>;
        set_session: (json: string) => AssembledTransaction<void>;
        flyby_action: (json: string) => AssembledTransaction<Result<null, Error>>;
        flyby_undelegate: (json: string) => AssembledTransaction<Result<null, Error>>;
        request_undelegation: (json: string) => AssembledTransaction<number>;
    };
}
