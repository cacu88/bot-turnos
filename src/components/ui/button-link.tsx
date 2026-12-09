import Link from "next/link";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./button";

type Props = {
  href: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
  children: React.ReactNode;
};

// Enlace con forma de botón. Los de afuera (Telegram, GitHub) van con <a>, los del sitio con <Link>.
export function ButtonLink({
  href,
  variant,
  size = "lg",
  className,
  children,
}: Props) {
  const classes = buttonClass(variant, size, className);
  return href.startsWith("http") ? (
    <a href={href} className={classes}>
      {children}
    </a>
  ) : (
    <Link href={href} className={classes}>
      {children}
    </Link>
  );
}
