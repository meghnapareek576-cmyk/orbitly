import type { HTMLAttributes, ReactNode } from "react";

type CardProps = HTMLAttributes<HTMLDivElement> & {
  tone?: "paper" | "olive" | "stone" | "outline";
  children: ReactNode;
};

export function Card({ tone = "paper", className = "", children, ...rest }: CardProps) {
  return (
    <section className={`card card--${tone} ${className}`.trim()} {...rest}>
      {children}
    </section>
  );
}

type CardHeadProps = {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
  icon?: ReactNode;
};

export function CardHead({ eyebrow, title, action, icon }: CardHeadProps) {
  return (
    <header className="card__head">
      <div>
        {eyebrow && (
          <p className="card__eyebrow">
            {icon}
            {eyebrow}
          </p>
        )}
        <h2 className="card__title">{title}</h2>
      </div>
      {action && <div className="card__action">{action}</div>}
    </header>
  );
}
