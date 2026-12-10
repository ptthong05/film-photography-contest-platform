import { useState } from "react";
import { CoverArt } from "../../../components/CoverArt";
import streetLifeImage from "../assets/street-life.webp";

interface ContestCoverProps {
  title?: string;
  seed?: number;
  className?: string;
  imageUrl?: string;
}

const DEFAULT_COVERS = [
  "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1000&q=80",
  "https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1000&q=80",
  "https://images.unsplash.com/photo-1519501025264-65ba15a82390?auto=format&fit=crop&w=1000&q=80",
  "https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1000&q=80",
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80",
  "https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1000&q=80",
];

export function ContestCover({ title = "", seed = 0, className = "", imageUrl }: ContestCoverProps) {
  const safeTitle = (title ?? "").trim();
  const normalized = safeTitle.toLocaleLowerCase("vi-VN");
  const customImage = imageUrl || (normalized === "street life" ? streetLifeImage : undefined);
  const fallbackImage = DEFAULT_COVERS[Math.abs(seed || 0) % DEFAULT_COVERS.length];
  const image = customImage ?? fallbackImage;
  const [failedImage, setFailedImage] = useState<string | null>(null);

  if (!image || failedImage === image) return <CoverArt seed={seed || 0} className={className} />;
  return <img src={image} alt={safeTitle || "Cuộc thi"} loading="lazy" onError={() => setFailedImage(image)} className={`object-cover ${className}`} />;
}
