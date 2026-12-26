export function PageTitle({ title, blurb }: { title: string; blurb?: string }) {
  return (
    <div className="mx-auto max-w-[1280px] px-6 pt-12">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">{title}</h1>
      {blurb && <p className="mt-3 max-w-[36em] text-xl text-muted">{blurb}</p>}
    </div>
  );
}
