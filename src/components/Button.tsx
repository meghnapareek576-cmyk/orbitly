import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

type Variant = "primary" | "dark" | "light" | "ghost" | "on-dark";
type Size = "md" | "sm" | "icon";

type CommonProps = {
  variant?: Variant;
  size?: Size;
  className?: string;
  children: ReactNode;
};

type ButtonProps = CommonProps &
  Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children"> & {
    to?: undefined;
  };

type LinkProps = CommonProps & {
  to: string;
};

type Props = ButtonProps | LinkProps;

export function Button(props: Props) {
  const { variant = "primary", size = "md", className = "", children } = props;
  const classes = ["btn", `btn--${variant}`, size !== "md" ? `btn--${size}` : "", className]
    .filter(Boolean)
    .join(" ");

  if ("to" in props && props.to) {
    const { to } = props;
    return (
      <Link to={to} className={classes}>
        {children}
      </Link>
    );
  }

  const { variant: _v, size: _s, className: _c, children: _ch, to: _t, ...rest } = props as ButtonProps;
  return (
    <button type="button" className={classes} {...rest}>
      {children}
    </button>
  );
}
