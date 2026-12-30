// Generated from endlessdefense.rv32a - Counter interface v0.1.0
// Generated from endlessdefense.rv32a - FlybyApp interface v0.1.0
// Generated from endlessdefense.rv32a - FlybyRandomApp interface v0.1.0
// Generated from endlessdefense.rv32a - FlybyTick interface v0.1.0
// DO NOT EDIT. Re-run codegen to update.

import * as __gh_protocol from "@thruputchain/protocol";
import * as __gh_protocol_utils from "@thruputchain/protocol/utils";
import * as __gh_contract_spec from "@thruputchain/contract-spec";
import * as __gh_client_contract from "@thruputchain/client/contract";

const __gh_s = __gh_contract_spec.contractSpecString;

const __gh_entrypoints = {
  Counter: {
    v0_1: {
      build: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("525c53d88ef0af3d")),
      commit: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("c2b9ae5ff39a7f33")),
      count: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("3c0ba224bffd79ca")),
      countEvery: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("f7e33186d817776c")),
      increment: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("009cca8514f955ce")),
      initialize: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("2bfe21a62e5119c4")),
      record: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("9917fb34cbc1349a")),
      roll: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("3dcf79a4e7c235be")),
      start: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("438d1454252df3f3")),
      upgrade: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("ba2416b4b61778b8")),
      waveClear: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("413f9a45642ffa02")),
    },
  },
  FlybyApp: {
    v0_1: {
      flybyReceive: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("cfeea54a3b0857b7")),
      flybyRelease: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("309a240177029fe7")),
    },
  },
  FlybyRandomApp: {
    v0_1: {
      flybyRandom: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("9aaacdcf4a800fdf")),
    },
  },
  FlybyTick: {
    v0_1: {
      flybyTick: __gh_protocol.contractEntrypointID(__gh_protocol_utils.fromHex("ae15cfbfbd8e4d8b")),
    },
  },
} as const;

export namespace endlessdefense {

  export namespace v0_1 {

    export interface Config { "port": __gh_protocol.ContractAddress; "home": __gh_codegen.flyby_engine$v0_1$StellarAddress; "tasks": __gh_protocol.ContractAddress; "random": __gh_protocol.ContractAddress; }

    export type CounterError = 1n | 2n | 3n | 4n | 5n;

    export namespace record {

      export interface Count { "total": bigint; "wave": bigint; "lives": bigint; "gold": bigint; "kills": bigint; "leaked": bigint; "difficulty": bigint; "started": bigint; "finished": bigint; "towers": bigint; "commits": bigint; }
    }
  }
}

export namespace flyby_engine {

  export namespace v0_1 {

    export type StellarAddress =
      { case: "Account"; value: readonly [__gh_client_contract.FixedBytes<32>] }
      | { case: "Contract"; value: readonly [__gh_client_contract.FixedBytes<32>] };
  }
}

export namespace Counter {

  export namespace v0_1 {

    export interface BuildArgs {
      delegation: bigint;
      kind: bigint;
    }
    export type BuildResult = void;

    export interface CommitArgs {
      delegation: bigint;
    }
    export type CommitResult = void;

    export interface CountArgs {
      delegation: bigint;
    }
    export type CountResult = bigint;

    export interface CountEveryArgs {
      delegation: bigint;
      ms: bigint;
      times: bigint;
    }
    export type CountEveryResult = void;

    export interface IncrementArgs {
      delegation: bigint;
    }
    export type IncrementResult = void;

    export interface InitializeArgs {
      config: __gh_codegen.endlessdefense$v0_1$Config;
    }
    export type InitializeResult = void;

    export interface RecordArgs {
      delegation: bigint;
    }
    export type RecordResult = __gh_codegen.endlessdefense$v0_1$record$Count | null;

    export interface RollArgs {
      delegation: bigint;
      seed: __gh_client_contract.FixedBytes<32>;
    }
    export type RollResult = void;

    export interface StartArgs {
      delegation: bigint;
      difficulty: bigint;
    }
    export type StartResult = void;

    export interface UpgradeArgs {
      delegation: bigint;
    }
    export type UpgradeResult = void;

    export interface WaveClearArgs {
      delegation: bigint;
      kills: bigint;
      leaked: bigint;
    }
    export type WaveClearResult = void;

    export type DeclaredException =
      {
        kind: "declared";
        name: "CounterError";
        selector: 0x2d09f6b0fa082a4cn;
        value: __gh_codegen.endlessdefense$v0_1$CounterError;
      };
    export type Exception = __gh_client_contract.ContractException<DeclaredException>;
  }
}

export namespace FlybyApp {

  export namespace v0_1 {

    export interface FlybyReceiveArgs {
      delegation: bigint;
      app: __gh_codegen.flyby_engine$v0_1$StellarAddress;
      key: globalThis.Uint8Array;
      state: globalThis.Uint8Array;
      data: globalThis.Uint8Array;
    }
    export type FlybyReceiveResult = void;

    export interface FlybyReleaseArgs {
      delegation: bigint;
    }
    export type FlybyReleaseResult = void;

    export type DeclaredException = never;
    export type Exception = __gh_client_contract.ContractException<DeclaredException>;
  }
}

export namespace FlybyRandomApp {

  export namespace v0_1 {

    export interface FlybyRandomArgs {
      tag: bigint;
      value: __gh_client_contract.FixedBytes<32>;
    }
    export type FlybyRandomResult = void;

    export type DeclaredException = never;
    export type Exception = __gh_client_contract.ContractException<DeclaredException>;
  }
}

export namespace FlybyTick {

  export namespace v0_1 {

    export interface FlybyTickArgs {
      tag: bigint;
    }
    export type FlybyTickResult = boolean;

    export type DeclaredException = never;
    export type Exception = __gh_client_contract.ContractException<DeclaredException>;
  }
}

export const spec: __gh_client_contract.ContractSpec = {
  interfaces: [
    {
      name: __gh_s("Counter"),
      vers: __gh_s("0.1.0"),
      throws: [
        { selector: 0x2d09f6b0fa082a4cn, ty: { v: __gh_contract_spec.ContractTypeKind.Named, named: { name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense"), declared: __gh_s("CounterError") }, args: [] } } },
      ],
      methods: [
        {
          name: __gh_s("build"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("kind"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("commit"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("count"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.I128 },
          effect: null,
        },
        {
          name: __gh_s("count_every"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("ms"), ty: { v: __gh_contract_spec.ContractTypeKind.U32 } },
            { name: __gh_s("times"), ty: { v: __gh_contract_spec.ContractTypeKind.U32 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("increment"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("initialize"),
          args: [
            { name: __gh_s("config"), ty: { v: __gh_contract_spec.ContractTypeKind.Named, named: { name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense"), declared: __gh_s("Config") }, args: [] } } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("record"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Option, option_inner: { v: __gh_contract_spec.ContractTypeKind.Named, named: { name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense::record"), declared: __gh_s("Count") }, args: [] } } },
          effect: null,
        },
        {
          name: __gh_s("roll"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("seed"), ty: { v: __gh_contract_spec.ContractTypeKind.Array, array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n } } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("start"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("difficulty"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("upgrade"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
        {
          name: __gh_s("wave_clear"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("kills"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("leaked"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: null,
        },
      ],
    },
    {
      name: __gh_s("FlybyApp"),
      vers: __gh_s("0.1.0"),
      throws: [
      ],
      methods: [
        {
          name: __gh_s("flyby_receive"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("app"), ty: { v: __gh_contract_spec.ContractTypeKind.Named, named: { name: { crate_name: __gh_s("flyby-engine"), major: __gh_s("0.1"), module_path: __gh_s("flyby_engine"), declared: __gh_s("StellarAddress") }, args: [] } } },
            { name: __gh_s("key"), ty: { v: __gh_contract_spec.ContractTypeKind.Vector, vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 128n } } },
            { name: __gh_s("state"), ty: { v: __gh_contract_spec.ContractTypeKind.Vector, vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 4096n } } },
            { name: __gh_s("data"), ty: { v: __gh_contract_spec.ContractTypeKind.Vector, vector: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, max_len: 768n } } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging,
        },
        {
          name: __gh_s("flyby_release"),
          args: [
            { name: __gh_s("delegation"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging,
        },
      ],
    },
    {
      name: __gh_s("FlybyRandomApp"),
      vers: __gh_s("0.1.0"),
      throws: [
      ],
      methods: [
        {
          name: __gh_s("flyby_random"),
          args: [
            { name: __gh_s("tag"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
            { name: __gh_s("value"), ty: { v: __gh_contract_spec.ContractTypeKind.Array, array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n } } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Void },
          effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging,
        },
      ],
    },
    {
      name: __gh_s("FlybyTick"),
      vers: __gh_s("0.1.0"),
      throws: [
      ],
      methods: [
        {
          name: __gh_s("flyby_tick"),
          args: [
            { name: __gh_s("tag"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          ],
          return_type: { v: __gh_contract_spec.ContractTypeKind.Bool },
          effect: __gh_client_contract.ContractMethodEffect.EffectStateChanging,
        },
      ],
    },
  ],
  type_defs: [
    {
      v: __gh_contract_spec.ContractTypeDefKind.TypeDefStruct,
      struct_def: {
        name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense"), declared: __gh_s("Config") },
        type_params: [],
        fields: [
          { name: __gh_s("port"), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
          { name: __gh_s("home"), ty: { v: __gh_contract_spec.ContractTypeKind.Named, named: { name: { crate_name: __gh_s("flyby-engine"), major: __gh_s("0.1"), module_path: __gh_s("flyby_engine"), declared: __gh_s("StellarAddress") }, args: [] } } },
          { name: __gh_s("tasks"), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
          { name: __gh_s("random"), ty: { v: __gh_contract_spec.ContractTypeKind.Address } },
        ],
      },
    },
    {
      v: __gh_contract_spec.ContractTypeDefKind.TypeDefEnum,
      enum_def: {
        name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense"), declared: __gh_s("CounterError") },
        variants: [
          { name: __gh_s("AlreadyInitialized"), value: 1n },
          { name: __gh_s("Stranger"), value: 2n },
          { name: __gh_s("NotAllowed"), value: 3n },
          { name: __gh_s("NotHere"), value: 4n },
          { name: __gh_s("BadState"), value: 5n },
        ],
      },
    },
    {
      v: __gh_contract_spec.ContractTypeDefKind.TypeDefStruct,
      struct_def: {
        name: { crate_name: __gh_s("endlessdefense"), major: __gh_s("0.1"), module_path: __gh_s("endlessdefense::record"), declared: __gh_s("Count") },
        type_params: [],
        fields: [
          { name: __gh_s("total"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("wave"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("lives"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("gold"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("kills"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("leaked"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("difficulty"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("started"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("finished"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("towers"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
          { name: __gh_s("commits"), ty: { v: __gh_contract_spec.ContractTypeKind.U64 } },
        ],
      },
    },
    {
      v: __gh_contract_spec.ContractTypeDefKind.TypeDefUnion,
      union_def: {
        name: { crate_name: __gh_s("flyby-engine"), major: __gh_s("0.1"), module_path: __gh_s("flyby_engine"), declared: __gh_s("StellarAddress") },
        type_params: [],
        cases: [
          {
            name: __gh_s("Account"),
            discriminant: 0n,
            case_type: { v: __gh_contract_spec.ContractUnionCaseKind.UnionCaseTuple, tuple: [{ v: __gh_contract_spec.ContractTypeKind.Array, array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n } }] },
          },
          {
            name: __gh_s("Contract"),
            discriminant: 1n,
            case_type: { v: __gh_contract_spec.ContractUnionCaseKind.UnionCaseTuple, tuple: [{ v: __gh_contract_spec.ContractTypeKind.Array, array: { element: { v: __gh_contract_spec.ContractTypeKind.U8 }, len: 32n } }] },
          },
        ],
      },
    },
  ],
  events: [
  ],
};

const __gh_codecs = __gh_client_contract.createContractCodecContext(spec.type_defs);

export const Counter = {
  v0_1: {
    build: __gh_client_contract.defineContractMethod<
      Counter.v0_1.BuildArgs,
      Counter.v0_1.BuildResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "build",
      publicName: "build",
      entrypoint: __gh_entrypoints.Counter.v0_1.build,
      effect: spec.interfaces[0]!.methods[0]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[0]!.args[0]!.ty,
        },
        {
          abiName: "kind",
          publicName: "kind",
          type: spec.interfaces[0]!.methods[0]!.args[1]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[0]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    commit: __gh_client_contract.defineContractMethod<
      Counter.v0_1.CommitArgs,
      Counter.v0_1.CommitResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "commit",
      publicName: "commit",
      entrypoint: __gh_entrypoints.Counter.v0_1.commit,
      effect: spec.interfaces[0]!.methods[1]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[1]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[1]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    count: __gh_client_contract.defineContractMethod<
      Counter.v0_1.CountArgs,
      Counter.v0_1.CountResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "count",
      publicName: "count",
      entrypoint: __gh_entrypoints.Counter.v0_1.count,
      effect: spec.interfaces[0]!.methods[2]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[2]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[2]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    countEvery: __gh_client_contract.defineContractMethod<
      Counter.v0_1.CountEveryArgs,
      Counter.v0_1.CountEveryResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "count_every",
      publicName: "countEvery",
      entrypoint: __gh_entrypoints.Counter.v0_1.countEvery,
      effect: spec.interfaces[0]!.methods[3]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[3]!.args[0]!.ty,
        },
        {
          abiName: "ms",
          publicName: "ms",
          type: spec.interfaces[0]!.methods[3]!.args[1]!.ty,
        },
        {
          abiName: "times",
          publicName: "times",
          type: spec.interfaces[0]!.methods[3]!.args[2]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[3]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    increment: __gh_client_contract.defineContractMethod<
      Counter.v0_1.IncrementArgs,
      Counter.v0_1.IncrementResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "increment",
      publicName: "increment",
      entrypoint: __gh_entrypoints.Counter.v0_1.increment,
      effect: spec.interfaces[0]!.methods[4]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[4]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[4]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    initialize: __gh_client_contract.defineContractMethod<
      Counter.v0_1.InitializeArgs,
      Counter.v0_1.InitializeResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "initialize",
      publicName: "initialize",
      entrypoint: __gh_entrypoints.Counter.v0_1.initialize,
      effect: spec.interfaces[0]!.methods[5]!.effect,
      args: [
        {
          abiName: "config",
          publicName: "config",
          type: spec.interfaces[0]!.methods[5]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[5]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    record: __gh_client_contract.defineContractMethod<
      Counter.v0_1.RecordArgs,
      Counter.v0_1.RecordResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "record",
      publicName: "record",
      entrypoint: __gh_entrypoints.Counter.v0_1.record,
      effect: spec.interfaces[0]!.methods[6]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[6]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[6]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    roll: __gh_client_contract.defineContractMethod<
      Counter.v0_1.RollArgs,
      Counter.v0_1.RollResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "roll",
      publicName: "roll",
      entrypoint: __gh_entrypoints.Counter.v0_1.roll,
      effect: spec.interfaces[0]!.methods[7]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[7]!.args[0]!.ty,
        },
        {
          abiName: "seed",
          publicName: "seed",
          type: spec.interfaces[0]!.methods[7]!.args[1]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[7]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    start: __gh_client_contract.defineContractMethod<
      Counter.v0_1.StartArgs,
      Counter.v0_1.StartResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "start",
      publicName: "start",
      entrypoint: __gh_entrypoints.Counter.v0_1.start,
      effect: spec.interfaces[0]!.methods[8]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[8]!.args[0]!.ty,
        },
        {
          abiName: "difficulty",
          publicName: "difficulty",
          type: spec.interfaces[0]!.methods[8]!.args[1]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[8]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    upgrade: __gh_client_contract.defineContractMethod<
      Counter.v0_1.UpgradeArgs,
      Counter.v0_1.UpgradeResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "upgrade",
      publicName: "upgrade",
      entrypoint: __gh_entrypoints.Counter.v0_1.upgrade,
      effect: spec.interfaces[0]!.methods[9]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[9]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[9]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
    waveClear: __gh_client_contract.defineContractMethod<
      Counter.v0_1.WaveClearArgs,
      Counter.v0_1.WaveClearResult,
      Counter.v0_1.DeclaredException
    >({
      interfaceName: "Counter",
      interfaceVersion: "0.1.0",
      abiName: "wave_clear",
      publicName: "waveClear",
      entrypoint: __gh_entrypoints.Counter.v0_1.waveClear,
      effect: spec.interfaces[0]!.methods[10]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[0]!.methods[10]!.args[0]!.ty,
        },
        {
          abiName: "kills",
          publicName: "kills",
          type: spec.interfaces[0]!.methods[10]!.args[1]!.ty,
        },
        {
          abiName: "leaked",
          publicName: "leaked",
          type: spec.interfaces[0]!.methods[10]!.args[2]!.ty,
        },
      ],
      returnType: spec.interfaces[0]!.methods[10]!.return_type,
      throws: [
        {
          selector: 0x2d09f6b0fa082a4cn,
          name: "CounterError",
          type: spec.interfaces[0]!.throws[0]!.ty,
        },
      ],
      codecs: __gh_codecs,
    }),
  },
} as const;

export const FlybyApp = {
  v0_1: {
    /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
    flybyReceive: __gh_client_contract.defineContractMethod<
      FlybyApp.v0_1.FlybyReceiveArgs,
      FlybyApp.v0_1.FlybyReceiveResult,
      FlybyApp.v0_1.DeclaredException
    >({
      interfaceName: "FlybyApp",
      interfaceVersion: "0.1.0",
      abiName: "flyby_receive",
      publicName: "flybyReceive",
      entrypoint: __gh_entrypoints.FlybyApp.v0_1.flybyReceive,
      effect: spec.interfaces[1]!.methods[0]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[1]!.methods[0]!.args[0]!.ty,
        },
        {
          abiName: "app",
          publicName: "app",
          type: spec.interfaces[1]!.methods[0]!.args[1]!.ty,
        },
        {
          abiName: "key",
          publicName: "key",
          type: spec.interfaces[1]!.methods[0]!.args[2]!.ty,
        },
        {
          abiName: "state",
          publicName: "state",
          type: spec.interfaces[1]!.methods[0]!.args[3]!.ty,
        },
        {
          abiName: "data",
          publicName: "data",
          type: spec.interfaces[1]!.methods[0]!.args[4]!.ty,
        },
      ],
      returnType: spec.interfaces[1]!.methods[0]!.return_type,
      throws: [
      ],
      codecs: __gh_codecs,
    }),
    /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
    flybyRelease: __gh_client_contract.defineContractMethod<
      FlybyApp.v0_1.FlybyReleaseArgs,
      FlybyApp.v0_1.FlybyReleaseResult,
      FlybyApp.v0_1.DeclaredException
    >({
      interfaceName: "FlybyApp",
      interfaceVersion: "0.1.0",
      abiName: "flyby_release",
      publicName: "flybyRelease",
      entrypoint: __gh_entrypoints.FlybyApp.v0_1.flybyRelease,
      effect: spec.interfaces[1]!.methods[1]!.effect,
      args: [
        {
          abiName: "delegation",
          publicName: "delegation",
          type: spec.interfaces[1]!.methods[1]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[1]!.methods[1]!.return_type,
      throws: [
      ],
      codecs: __gh_codecs,
    }),
  },
} as const;

export const FlybyRandomApp = {
  v0_1: {
    /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
    flybyRandom: __gh_client_contract.defineContractMethod<
      FlybyRandomApp.v0_1.FlybyRandomArgs,
      FlybyRandomApp.v0_1.FlybyRandomResult,
      FlybyRandomApp.v0_1.DeclaredException
    >({
      interfaceName: "FlybyRandomApp",
      interfaceVersion: "0.1.0",
      abiName: "flyby_random",
      publicName: "flybyRandom",
      entrypoint: __gh_entrypoints.FlybyRandomApp.v0_1.flybyRandom,
      effect: spec.interfaces[2]!.methods[0]!.effect,
      args: [
        {
          abiName: "tag",
          publicName: "tag",
          type: spec.interfaces[2]!.methods[0]!.args[0]!.ty,
        },
        {
          abiName: "value",
          publicName: "value",
          type: spec.interfaces[2]!.methods[0]!.args[1]!.ty,
        },
      ],
      returnType: spec.interfaces[2]!.methods[0]!.return_type,
      throws: [
      ],
      codecs: __gh_codecs,
    }),
  },
} as const;

export const FlybyTick = {
  v0_1: {
    /** Declared effect: stateChanging. Author declaration; not compiler/runtime enforced. */
    flybyTick: __gh_client_contract.defineContractMethod<
      FlybyTick.v0_1.FlybyTickArgs,
      FlybyTick.v0_1.FlybyTickResult,
      FlybyTick.v0_1.DeclaredException
    >({
      interfaceName: "FlybyTick",
      interfaceVersion: "0.1.0",
      abiName: "flyby_tick",
      publicName: "flybyTick",
      entrypoint: __gh_entrypoints.FlybyTick.v0_1.flybyTick,
      effect: spec.interfaces[3]!.methods[0]!.effect,
      args: [
        {
          abiName: "tag",
          publicName: "tag",
          type: spec.interfaces[3]!.methods[0]!.args[0]!.ty,
        },
      ],
      returnType: spec.interfaces[3]!.methods[0]!.return_type,
      throws: [
      ],
      codecs: __gh_codecs,
    }),
  },
} as const;

export const endlessdefense = {
  v0_1: {
    CounterError: {
      "AlreadyInitialized": 1n,
      "Stranger": 2n,
      "NotAllowed": 3n,
      "NotHere": 4n,
      "BadState": 5n,
    },
  },
} as const;

// The types the namespaces above refer to, under names no declaration can capture.
export namespace __gh_codegen {
  export type endlessdefense$v0_1$Config = endlessdefense.v0_1.Config;
  export type endlessdefense$v0_1$CounterError = endlessdefense.v0_1.CounterError;
  export type endlessdefense$v0_1$record$Count = endlessdefense.v0_1.record.Count;
  export type flyby_engine$v0_1$StellarAddress = flyby_engine.v0_1.StellarAddress;
}
