import { FAB_HOME } from '@/lib/fab-products';

export function BrandLogo({ size = 'default' }: { size?: 'default' | 'compact' }) {
  return (
    <span className={`brand-lockup ${size === 'compact' ? 'is-compact' : ''}`}>
      <img
        className="brand-emblem"
        src="/brand/five-eras-logo.svg"
        alt="Five Eras of Money emblem"
        width={size === 'compact' ? 30 : 38}
        height={size === 'compact' ? 30 : 38}
      />
      <span className="brand-wordmark">
        <strong>
          Five Eras <em>of Money</em>
        </strong>
        {size === 'default' && <small>INTERACTIVE MONEY STORY</small>}
      </span>
    </span>
  );
}

export function SponsorBadge({
  variant = 'topbar',
  label
}: {
  variant?: 'topbar' | 'hero' | 'section' | 'footer';
  label?: string;
}) {
  const caption = label ?? (variant === 'section' ? 'PRESENTED BY OUR SPONSOR' : 'SPONSORED BY');

  return (
    <a
      className={`sponsor-badge sponsor-${variant}`}
      href={FAB_HOME}
      target="_blank"
      rel="noreferrer"
      aria-label="Sponsored by First Abu Dhabi Bank (FAB)"
      title="Official Sponsor: First Abu Dhabi Bank (FAB)"
    >
      <span className="sponsor-label">{caption}</span>
      <img
        className="sponsor-logo"
        src="/brand/fab-sponsor.png"
        alt="First Abu Dhabi Bank (FAB)"
        width={272}
        height={166}
      />
    </a>
  );
}
