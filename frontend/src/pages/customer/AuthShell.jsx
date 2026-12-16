import { resolveImage } from '@/utils/format';

export default function AuthShell({ children, quote }) {
  return (
    <div className="bg-brand-gradient-soft">
      <div className="container-shop py-8 lg:py-14">
        <div className="mx-auto grid max-w-[1040px] overflow-hidden rounded-[24px] border border-line bg-white shadow-soft lg:grid-cols-[1fr_1.05fr]">
          <div className="relative hidden min-h-[620px] lg:block">
            <img src={resolveImage('/images/hero/auth.jpg')} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#243c36]/70 via-[#243c36]/10 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-10 text-white">
              <p className="font-display text-[34px] leading-tight font-semibold">{quote.title}</p>
              <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/85">{quote.text}</p>
            </div>
          </div>
          <div className="p-6 sm:p-10 lg:p-12">{children}</div>
        </div>
      </div>
    </div>
  );
}
