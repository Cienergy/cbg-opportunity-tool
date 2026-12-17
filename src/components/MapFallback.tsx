type Props = { height?: number | string; message?: string };

export function MapFallback({
  height = 320,
  message = "Map needs WebGL in this browser. Lists and scores still work — use another browser or enable hardware acceleration for the map.",
}: Props) {
  return (
    <div
      className="flex w-full items-center justify-center rounded-2xl border border-dashed border-line/80 bg-mist/40 px-4 text-center text-sm text-muted"
      style={{ height }}
    >
      <p className="max-w-sm leading-relaxed">{message}</p>
    </div>
  );
}

export function canUseWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(
      canvas.getContext("webgl2") ||
      canvas.getContext("webgl") ||
      canvas.getContext("experimental-webgl")
    );
  } catch {
    return false;
  }
}
