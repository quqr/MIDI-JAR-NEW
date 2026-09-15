import * as smplr from "smplr";
import type { InstrumentInfo, InstrumentFactoryType } from "@/stores/sampler";
import type { SmplrInstance } from "./types";
import { createLogger } from "@/utils/logger";
const logger = createLogger("InstrumentFactory");
type FactoryFn = (
  ctx: BaseAudioContext,
  options: Record<string, unknown>,
) => SmplrInstance;
interface CommonOptions {
  volume: number;
  loader: unknown;
  scheduler: unknown;
}
interface FactoryConfig {
  build: FactoryFn;
  options: (
    info: InstrumentInfo,
    common: CommonOptions,
  ) => Record<string, unknown>;
}
type SmplrCtor<TOpts> = (ctx: BaseAudioContext, options: TOpts) => unknown;
function wrapCtor<TOpts>(ctor: SmplrCtor<TOpts>): FactoryFn {
  return (ctx, options) =>
    ctor(ctx, options as unknown as TOpts) as unknown as SmplrInstance;
}
function factoryInstrument(info: InstrumentInfo): string {
  return (info.factoryOptions?.instrument as string) ?? info.id;
}
const FACTORY_CONFIGS: Record<InstrumentFactoryType, FactoryConfig> = {
  "splendid-grand-piano": {
    build: wrapCtor(smplr.SplendidGrandPiano),
    options: (_info, common) => ({ ...common, decayTime: 0.5 }),
  },
  soundfont: {
    build: wrapCtor(smplr.Soundfont),
    options: (info, common) => ({ ...common, instrument: info.id }),
  },
  "electric-piano": {
    build: wrapCtor(smplr.ElectricPiano),
    options: (info, common) => ({
      ...common,
      instrument: factoryInstrument(info),
    }),
  },
  mallet: {
    build: wrapCtor(smplr.Mallet),
    options: (info, common) => ({
      ...common,
      instrument: factoryInstrument(info),
    }),
  },
  mellotron: {
    build: wrapCtor(smplr.Mellotron),
    options: (info, common) => ({
      ...common,
      instrument: factoryInstrument(info),
    }),
  },
  "drum-machine": {
    build: wrapCtor(smplr.DrumMachine),
    options: (_info, common) => ({ ...common, instrument: "TR-808" }),
  },
  smolken: {
    build: wrapCtor(smplr.Smolken),
    options: (info, common) => ({
      ...common,
      instrument: factoryInstrument(info),
    }),
  },
  versilian: {
    build: wrapCtor(smplr.Versilian),
    options: (info, common) => ({
      ...common,
      instrument: factoryInstrument(info),
    }),
  },
  "drum-abuse": {
    build: wrapCtor(smplr.Soundfont),
    options: (info, common) => ({ ...common, instrument: info.id }),
  },
};
export function createInstrument(
  ctx: BaseAudioContext,
  loader: unknown,
  scheduler: unknown,
  info: InstrumentInfo,
): SmplrInstance {
  const config = FACTORY_CONFIGS[info.factory] ?? FACTORY_CONFIGS.soundfont;
  const common: CommonOptions = { volume: 100, loader, scheduler };
  const options = config.options(info, common);
  logger.debug("[InstrumentFactory] Creating %s via %s", info.id, info.factory);
  return config.build(ctx, options);
}
