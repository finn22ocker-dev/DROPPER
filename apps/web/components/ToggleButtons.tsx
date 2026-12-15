'use client';
import { useUserState } from './UserState';

export function FavoriteButton({ productId, compact }: { productId: string; compact?: boolean }) {
  const { state, toggle } = useUserState();
  const on = state.favorites.includes(productId);
  return (
    <button type="button" className={`btn ${compact ? 'btn-sm icon-btn' : ''}`} aria-pressed={on}
      aria-label={on ? 'Von Merkliste entfernen' : 'Auf die Merkliste'} onClick={(e) => { e.preventDefault(); void toggle('favorites', productId); }}>
      <span aria-hidden>{on ? '♥' : '♡'}</span>{!compact && (on ? 'Gemerkt' : 'Merken')}
    </button>
  );
}

export function FollowButton({ brandId, brandName }: { brandId: string; brandName: string }) {
  const { state, toggle } = useUserState();
  const on = state.follows.includes(brandId);
  return (
    <button type="button" className={`btn ${on ? '' : 'btn-primary'}`} aria-pressed={on}
      aria-label={on ? `${brandName} nicht mehr folgen` : `${brandName} folgen`} onClick={() => void toggle('follows', brandId)}>
      {on ? '✓ Gefolgt' : '+ Folgen'}
    </button>
  );
}

export function RemindButton({ releaseId, title, disabled }: { releaseId: string; title: string; disabled?: boolean }) {
  const { state, toggle } = useUserState();
  const on = state.reminders.includes(releaseId);
  return (
    <button type="button" className="btn btn-sm" aria-pressed={on} disabled={disabled}
      aria-label={on ? `Erinnerung für ${title} entfernen` : `Erinnerung für ${title} setzen`} onClick={() => void toggle('reminders', releaseId)}>
      <span aria-hidden>{on ? '🔔' : '🔕'}</span>{on ? 'Erinnerung aktiv' : 'Erinnern'}
    </button>
  );
}
