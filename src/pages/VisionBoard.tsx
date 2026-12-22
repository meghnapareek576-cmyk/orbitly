import { Compass, Heart, Pin, Sparkles, Sun } from "lucide-react";
import { Button } from "../components/Button";
import { Card } from "../components/Card";
import { DoodleNote, PageDoodles, SunflowerDoodle, UfoDoodle } from "../components/Doodles";
import { PageHeader } from "../components/PageHeader";

const PROMPTS = [
  {
    icon: Sun,
    number: "01",
    text: "A place I want to wake up in.",
    tag: "Space",
  },
  {
    icon: Heart,
    number: "02",
    text: "The person I am becoming, one habit at a time.",
    tag: "Self",
  },
  {
    icon: Compass,
    number: "03",
    text: "A moment I am working toward this year.",
    tag: "Milestone",
  },
];

export function VisionBoardPage() {
  return (
    <div className="page">
      <PageDoodles variant="vision" />
      <PageHeader
        eyebrow="Vision Board"
        title={
          <>
            A place for the life you are <em>building.</em>
          </>
        }
        description="Pin images, words and moments that pull you forward. On the hard days, this is where you come to remember why."
      />

      <div className="page-flourish">
        <DoodleNote icon="sunflower">grow toward the sun</DoodleNote>
      </div>

      <Card tone="outline" className="vision-canvas">
        <span className="orb orb--c" aria-hidden="true" />
        <SunflowerDoodle size={64} className="vision-canvas__flower vision-canvas__flower--a" />
        <SunflowerDoodle size={46} className="vision-canvas__flower vision-canvas__flower--b" />
        <UfoDoodle size={52} className="vision-canvas__flower vision-canvas__ufo" />
        <div className="vision-canvas__inner">
          <span className="empty__icon" aria-hidden="true">
            <Pin size={25} strokeWidth={1.5} />
          </span>
          <h2 className="vision-canvas__title">
            Your future starts as a <em>collage.</em>
          </h2>
          <p className="vision-canvas__desc">
            This canvas stays beautifully blank until you add your first vision. Think of a feeling,
            a room, a trip, a version of your morning — then pin it here.
          </p>
          <div className="head-action head-action--center">
            <Button variant="primary" disabled title="Vision pinning opens in the next stage">
              <Sparkles size={17} aria-hidden="true" />
              Pin your first vision
            </Button>
            <span className="soon-note">Vision pinning opens in Stage 2</span>
          </div>
        </div>
      </Card>

      <section className="ideas" aria-labelledby="vision-prompts-title">
        <div className="section-head">
          <p className="eyebrow">Prompts to begin</p>
          <h2 id="vision-prompts-title" className="section-head__title">
            Three questions worth pinning.
          </h2>
        </div>
        <div className="prompt-grid">
          {PROMPTS.map((p) => (
            <Card key={p.number} tone="paper" className="prompt-card">
              <div className="prompt-card__top">
                <span className="prompt-card__icon" aria-hidden="true">
                  <p.icon size={19} strokeWidth={1.5} />
                </span>
                <span className="prompt-card__num">{p.number}</span>
              </div>
              <p className="prompt-card__text">“{p.text}”</p>
              <span className="prompt-card__tag">{p.tag}</span>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
