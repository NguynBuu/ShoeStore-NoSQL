import { Link } from 'react-router';
import { ArrowRight } from 'lucide-react';

export default function SectionHeading({ eyebrow, title, description, link }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-xl">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2 className="mt-2 font-display text-[28px] leading-tight font-semibold text-ink sm:text-[32px]">{title}</h2>
        {description && <p className="mt-2 text-[15px] text-muted">{description}</p>}
      </div>
      {link && (
        <Link to={link.to} className="group inline-flex items-center gap-2 text-sm font-semibold text-primary">
          {link.label}
          <ArrowRight size={16} className="transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </div>
  );
}
