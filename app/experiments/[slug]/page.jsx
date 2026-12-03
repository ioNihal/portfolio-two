import { notFound } from "next/navigation";
import ExperimentDetail from "@/components/Experiments/ExperimentDetail";
import ParticleColliderCanvas from "@/components/Experiments/ParticleCollider/ParticleColliderCanvas";
import ProceduralTowerCanvas from "@/components/Experiments/ProceduralTowerCanvas";
import StarryNightCanvas from "@/components/Experiments/StarryNightCanvas";
import UnreasonableZooCanvas from "@/components/Experiments/UnreasonableZooCanvas";
import V6EngineCanvas from "@/components/Experiments/V6Engine/V6EngineCanvas";
import { experiments } from "../experiments";

const experimentCanvases = {
  "starry-night": StarryNightCanvas,
  "procedural-tower": ProceduralTowerCanvas,
  "unreasonable-zoo": UnreasonableZooCanvas,
  "particle-collider": ParticleColliderCanvas,
  "v6-engine": V6EngineCanvas,
};

export function generateStaticParams() {
  return experiments.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const experiment = experiments.find((item) => item.slug === slug);

  if (!experiment) {
    return { title: "Experiment not found · Nihal K" };
  }

  return {
    title: `${experiment.title} · Experiments · Nihal K`,
    description: experiment.description,
    alternates: { canonical: `https://www.nihalu.com/experiments/${experiment.slug}` },
  };
}

export default async function ExperimentPage({ params }) {
  const { slug } = await params;
  const experiment = experiments.find((item) => item.slug === slug);
  const Canvas = experimentCanvases[slug];

  if (!experiment || !Canvas) notFound();

  return (
    <ExperimentDetail experiment={experiment} total={experiments.length}>
      <Canvas />
    </ExperimentDetail>
  );
}
