"use client";

import type {
  ComponentProps,
  ComponentPropsWithoutRef,
  HTMLAttributes,
  ReactNode,
} from "react";
import { LuExternalLink, LuInfo } from "../icons";
import { Link } from "../navigation";

export function PageHeading({
  className = "",
  ...props
}: ComponentProps<"h1">) {
  return <h1 {...props} className={`ui-page-title ${className}`} />;
}

export function SectionHeading({
  className = "",
  ...props
}: ComponentProps<"h2">) {
  return <h2 {...props} className={`ui-section-title ${className}`} />;
}

export function PageBanner({
  className = "",
  ...props
}: ComponentProps<"section">) {
  return <section {...props} className={`ui-page-banner ${className}`} />;
}

export function Surface({
  as: Element = "section",
  className = "",
  ...props
}: HTMLAttributes<HTMLElement> & {
  as?: "section" | "article" | "div" | "details";
}) {
  return <Element {...props} className={`ui-surface ${className}`} />;
}

export function Card({
  title,
  children,
  className = "",
  headingLevel = 2,
}: {
  title: ReactNode;
  children: ReactNode;
  className?: string;
  headingLevel?: 1 | 2;
}) {
  const Heading = headingLevel === 1 ? PageHeading : SectionHeading;
  return (
    <Surface className={`panel ${className}`}>
      <Heading>{title}</Heading>
      {children}
    </Surface>
  );
}

export function RecordCard({
  className = "",
  ...props
}: ComponentProps<typeof Surface>) {
  return <Surface as="div" {...props} className={`record ${className}`} />;
}

export function Button({ className = "", ...props }: ComponentProps<"button">) {
  return <button {...props} className={`btn ${className}`} />;
}

export function ButtonLink({
  className = "",
  ...props
}: ComponentProps<typeof Link>) {
  return <Link {...props} className={`btn ${className}`} />;
}

export function TextInput({
  className = "",
  ...props
}: ComponentProps<"input">) {
  return <input {...props} className={`input ${className}`} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select {...props} className={`select ${className}`} />;
}

export function TextArea({
  className = "",
  ...props
}: ComponentProps<"textarea">) {
  return <textarea {...props} className={`textarea ${className}`} />;
}

export function Field({
  label,
  children,
  className = "",
  ...props
}: ComponentPropsWithoutRef<"label"> & { label?: ReactNode }) {
  return (
    <label {...props} className={`field ${className}`}>
      {label && <span>{label}</span>}
      {children}
    </label>
  );
}

export function EmptyState({
  title,
  children,
  action,
  icon: Icon = LuInfo,
}: {
  title: string;
  children: ReactNode;
  icon?: typeof LuInfo;
  action?: { label: string } & (
    { to: string } | { onClick: React.MouseEventHandler<HTMLButtonElement> }
  );
}) {
  return (
    <div className="empty-state">
      <Icon aria-hidden="true" />
      <h3>{title}</h3>
      <p>{children}</p>
      {action &&
        ("to" in action ? (
          <ButtonLink className="btn-primary" to={action.to}>
            {action.label}
          </ButtonLink>
        ) : (
          <Button
            type="button"
            className="btn-primary"
            onClick={action.onClick}
          >
            {action.label}
          </Button>
        ))}
    </div>
  );
}

export function Badge({ className = "", ...props }: ComponentProps<"span">) {
  return <span {...props} className={`badge evidence-badge ${className}`} />;
}

export function EvidenceBadge({ children }: { children: ReactNode }) {
  return <Badge>{children}</Badge>;
}

export function ExternalLinkIcon() {
  return <LuExternalLink className="ui-external-icon" aria-hidden="true" />;
}
