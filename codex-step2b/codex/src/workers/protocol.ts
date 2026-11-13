/** Messages exchanged between the main thread and hash workers. */
export interface AnalyseRequest { readonly id: string; readonly file: File; readonly decodeImage: boolean }
export interface AnalyseResult {
  readonly id: string;
  sha256?: string;
  dHash?: string;
  pHash?: string;
  width?: number;
  height?: number;
  /** Laplacian variance at 256px width; lower = blurrier. */
  blur?: number;
  lumaMean?: number;
  lumaVariance?: number;
  error?: string;
}
