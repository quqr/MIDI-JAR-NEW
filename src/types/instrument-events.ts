import { Event } from "@/utils/delegate";
import type { InstrumentInfo } from "@/stores/sampler";
export interface InstrumentLoadStartArgs {
  instrumentId: string;
  instrument: InstrumentInfo;
}
export interface InstrumentLoadProgressArgs {
  instrumentId: string;
  progress: number;
}
export interface InstrumentLoadSuccessArgs {
  instrumentId: string;
  instrument: InstrumentInfo;
  fromCache: boolean;
}
export interface InstrumentLoadErrorArgs {
  instrumentId: string;
  error: Error;
}
export interface InstrumentCacheSwitchArgs {
  instrumentId: string;
}
export interface BatchDownloadStartArgs {
  total: number;
}
export interface BatchDownloadProgressArgs {
  completed: number;
  total: number;
  progress: number;
  activeDownloads: string[];
}
export interface BatchDownloadCompleteArgs {
  succeeded: string[];
  failed: Array<{ id: string; error: string }>;
}
export class InstrumentEvents {
  readonly onLoadStart = new Event<InstrumentLoadStartArgs>();
  readonly onLoadProgress = new Event<InstrumentLoadProgressArgs>();
  readonly onLoadSuccess = new Event<InstrumentLoadSuccessArgs>();
  readonly onLoadError = new Event<InstrumentLoadErrorArgs>();
  readonly onCacheSwitch = new Event<InstrumentCacheSwitchArgs>();
  readonly onBatchStart = new Event<BatchDownloadStartArgs>();
  readonly onBatchProgress = new Event<BatchDownloadProgressArgs>();
  readonly onBatchComplete = new Event<BatchDownloadCompleteArgs>();
}
