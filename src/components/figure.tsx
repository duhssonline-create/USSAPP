import { useEffect, useState } from "react";
import { getFigure } from "@/lib/uss/api";

export function Figure({ questionId }: { questionId: string }) {
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let cancel = false;
    getFigure({ data: questionId })
      .then((row) => {
        if (!cancel) setSrc(row.data);
      })
      .catch(() => {
        if (!cancel) setSrc(null);
      });
    return () => {
      cancel = true;
    };
  }, [questionId]);
  if (!src) return null;
  return (
    <img
      src={src}
      alt="Question figure"
      className="mt-4 max-h-80 w-full rounded-md border border-line bg-card object-contain"
    />
  );
}
