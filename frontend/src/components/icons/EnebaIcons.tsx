import type { CSSProperties } from 'react';

interface IconProps {
  size?: number;
  color?: string;
  style?: CSSProperties;
  filled?: boolean;
}

export function EnebaLogo({ width = 128, height = 40 }: { width?: number; height?: number }) {
  return (
    <svg viewBox="0 0 221.97 69" style={{ width, height, display: 'block', flexShrink: 0 }}>
      <path fill="#fd5a20" d="M.02 34.72C0 38.71 3.57 39.8 5.33 36.3c2.94-5.87 10.27-8.24 18.69-6.88 7.34 1.19-20.9-16.14-24 5.3z" />
      <path fill="#fdbf45" d="M42.82 14.13a13.79 13.79 0 0 0-5.26-5.72 1.49 1.49 0 0 1 .3-.47 1.8 1.8 0 0 0 .43-1.82 1.52 1.52 0 0 1 .26-1.34 1.72 1.72 0 0 0 .33-1.43 1.49 1.49 0 0 1 .12-.92c.3-.67.69-1.83-.1-2.26-.94-.5-2.17.68-2.65 1.7a1.48 1.48 0 0 1-.75.74 2.58 2.58 0 0 0-1.4 1.52 1.49 1.49 0 0 1-.86.97 2.59 2.59 0 0 0-1.33 1.23 25.7 25.7 0 0 0-14.03 1.78 29.89 29.89 0 0 0-12.75 9.84A26.38 26.38 0 0 0 .02 34.72a5.65 5.65 0 0 1 3-4.01 16.92 16.92 0 0 1 6.27-1.87 43.7 43.7 0 0 1 7.97-.19 64.39 64.39 0 0 1 8.09 1 19.52 19.52 0 0 0 9.2-.27 13.57 13.57 0 0 0 6.2-3.76 11.33 11.33 0 0 0 2.86-5.63 9.33 9.33 0 0 0-.79-5.86z" />
      <path fill="#fa9837" d="M25.35 29.66c10.1 1.92 16.54-3.13 18.07-8.82-7.13 14.87-19.84 4.3-34.78 5-5.05.24-7.99-1.6-2.75-8.88A26.39 26.39 0 0 0 .02 34.72c1.1-7 15.16-6.99 25.33-5.06z" />
      <path fill="#a30011" d="M51.32 6.26c-3.44-2-6.18.54-4.02 3.81 3.6 5.49 1.98 13.01-3.41 19.62-4.7 5.76 24.43-10 7.43-23.43z" />
      <path fill="#f33d96" d="M66.08 33.18c3.64-2.84 3.17-4.46-.5-4.84a29 29 0 0 0-2.3-9.26A26.38 26.38 0 0 0 51.31 6.26a5.64 5.64 0 0 1 1.97 4.6 16.92 16.92 0 0 1-1.52 6.37 43.7 43.7 0 0 1-3.83 7 64.39 64.39 0 0 1-4.93 6.5 19.52 19.52 0 0 0-4.37 8.1 13.57 13.57 0 0 0 .16 7.25 11.33 11.33 0 0 0 3.43 5.3 9.33 9.33 0 0 0 5.48 2.25 14.48 14.48 0 0 0 11.87-5.16 20.46 20.46 0 0 0 2.09-2.8 2.02 2.02 0 0 1 .68-.66c6.37-3.8 7.14-5.9 3.08-6.28 5.66-3.62 5.6-5.47.65-5.55z" />
      <path fill="#e10d66" d="M43.01 30.72c-6.72 7.79-5.57 15.89-1.42 20.06-9.29-13.62 6.23-19.32 13.1-32.6 2.32-4.5 5.38-6.12 9.06 2.07A26.39 26.39 0 0 0 51.32 6.26c5.5 4.47-1.54 16.63-8.3 24.46z" />
      <path fill="#1f9175" d="M50.27 64.85c3.46-2 2.61-5.63-1.3-5.39-6.55.4-12.28-4.74-15.33-12.7C31 39.8 30.17 72.91 50.27 64.84z" />
      <path fill="#7ef4c3" d="M45.3 64.27a16.92 16.92 0 0 1-4.76-4.49 43.7 43.7 0 0 1-4.17-6.8 64.38 64.38 0 0 1-3.19-7.5l-.19-.52c2.17-1.61 2.94-2.89 2.25-3.78-.59-.75-2.24-1.22-5.01-1.37a16.65 16.65 0 0 0-1.9-2.16 13.57 13.57 0 0 0-6.37-3.46 11.33 11.33 0 0 0-6.3.35 9.33 9.33 0 0 0-4.68 3.62 14.24 14.24 0 0 0-1.8 11.65c-1.62 2.23-2.3 3.81-2.08 4.74.25 1.1 1.74 1.3 4.37.63a27.55 27.55 0 0 0 6.82 7.57 29.89 29.89 0 0 0 14.92 6.1 26.38 26.38 0 0 0 17.06-4 5.64 5.64 0 0 1-4.97-.58z" />
      <path fill="#4cd69e" d="M33.18 45.48c-3.41-9.7-11.01-12.74-16.7-11.2 16.44-1.3 13.67 15 21.78 27.57 2.74 4.25 2.63 7.7-6.3 6.83a26.39 26.39 0 0 0 18.31-3.83c-6.6 2.55-13.65-9.6-17.09-19.37z" />
      <path d="M117.65 25.57a14.85 14.85 0 0 1 1.27-1.39 8.4 8.4 0 0 1 1.7-1.25 9.58 9.58 0 0 1 2.24-.9 11.21 11.21 0 0 1 2.93-.35 12.61 12.61 0 0 1 3.24.42 7.36 7.36 0 0 1 2.78 1.39 6.9 6.9 0 0 1 1.92 2.52 9.07 9.07 0 0 1 .72 3.82V46.9h-9.63V32.74a5.22 5.22 0 0 0-.6-2.57 2.45 2.45 0 0 0-2.36-1.08 3.69 3.69 0 0 0-1.66.34 4.22 4.22 0 0 0-1.18.86 3.29 3.29 0 0 0-.72 1.13 4.53 4.53 0 0 0-.28 1.23V46.9h-9.62V22.15h.34a13.3 13.3 0 0 1 8.91 3.42zM192.06 26.29a7.98 7.98 0 0 0-2.04-2.53 9.05 9.05 0 0 0-2.8-1.55 9.43 9.43 0 0 0-3.07-.53 10.22 10.22 0 0 0-4.24.93 11.29 11.29 0 0 0-3.4 2.27v-10.4a2.14 2.14 0 0 0-.57-1.82 13.3 13.3 0 0 0-8.14-2.78h-.91V46.9h.91a13.3 13.3 0 0 0 8.14-2.78l.3-.23a14.11 14.11 0 0 0 1.22 1.34 6.93 6.93 0 0 0 1.53 1.11 8.49 8.49 0 0 0 1.94.75 10.26 10.26 0 0 0 2.52.27 11.78 11.78 0 0 0 3.66-.55 8.85 8.85 0 0 0 2.98-1.62 7.66 7.66 0 0 0 2.01-2.62 8.12 8.12 0 0 0 .74-3.54v-9.25a7.43 7.43 0 0 0-.78-3.5zm-8.84 10.57q0 3.56-2.96 3.56a3.67 3.67 0 0 1-2.75-1.02 3.08 3.08 0 0 1-1-2.17v-5a3.24 3.24 0 0 1 .26-1.22 3.69 3.69 0 0 1 .76-1.16 4.13 4.13 0 0 1 1.25-.88 3.88 3.88 0 0 1 1.66-.35 2.39 2.39 0 0 1 2.13.95 4.87 4.87 0 0 1 .65 2.75zM196.76 26.7a8.01 8.01 0 0 1 2.01-2.7 9.03 9.03 0 0 1 2.98-1.72 10.94 10.94 0 0 1 3.66-.6 10.36 10.36 0 0 1 2.4.26 7.45 7.45 0 0 1 1.9.71 8.97 8.97 0 0 1 1.5 1.04 9.6 9.6 0 0 1 1.23 1.28l.86-.57a13.3 13.3 0 0 1 7.4-2.25h1.27V46.9h-1.27a13.3 13.3 0 0 1-7.4-2.25l-.86-.57a9.78 9.78 0 0 1-3.42 2.36 10.7 10.7 0 0 1-4.3.92 10.24 10.24 0 0 1-3.08-.48 8.81 8.81 0 0 1-2.8-1.46 7.62 7.62 0 0 1-2.04-2.43 7.16 7.16 0 0 1-.78-3.45V30.3a8.43 8.43 0 0 1 .74-3.59zm13.32 13.38a4.14 4.14 0 0 0 1.25-.88 3.68 3.68 0 0 0 .77-1.16 3.24 3.24 0 0 0 .25-1.23v-5.23a3.17 3.17 0 0 0-1.09-2 3.7 3.7 0 0 0-2.66-.96q-2.96 0-2.96 3.57v4.53a4.87 4.87 0 0 0 .65 2.75 2.39 2.39 0 0 0 2.13.95 3.88 3.88 0 0 0 1.66-.34zM163.72 36.17v-5a7.6 7.6 0 0 0-.98-3.77 9.45 9.45 0 0 0-2.7-3.01 13.5 13.5 0 0 0-4.1-1.99 17.43 17.43 0 0 0-5.09-.72 16.65 16.65 0 0 0-5.3.81 13.36 13.36 0 0 0-4.18 2.22 10.43 10.43 0 0 0-2.76 3.31 8.73 8.73 0 0 0-1 4.12v5.78a7.69 7.69 0 0 0 1.17 4.28 9.29 9.29 0 0 0 3.03 2.92 14.48 14.48 0 0 0 4.3 1.69 22.47 22.47 0 0 0 5.02.55 19.7 19.7 0 0 0 5.14-.62 12.74 12.74 0 0 0 3.98-1.78 8.45 8.45 0 0 0 2.56-2.73 6.76 6.76 0 0 0 .45-.94 12.25 12.25 0 0 0-8.06-3.04v.32q0 2.08-3.8 2.08a5.52 5.52 0 0 1-3.14-.71 2.82 2.82 0 0 1-1.02-2.48v-1.3zm-15.7-7.04a3.57 3.57 0 0 1 2.97-1.02 3.68 3.68 0 0 1 2.82.88 3.4 3.4 0 0 1 .79 2.36v.23h-7.36a3.9 3.9 0 0 1 .79-2.45zM105.22 36.17v-5a7.6 7.6 0 0 0-.97-3.77 9.45 9.45 0 0 0-2.7-3.01 13.5 13.5 0 0 0-4.1-1.99 17.43 17.43 0 0 0-5.09-.72 16.65 16.65 0 0 0-5.3.81 13.36 13.36 0 0 0-4.18 2.22 10.43 10.43 0 0 0-2.76 3.31 8.73 8.73 0 0 0-1 4.12v5.78a7.69 7.69 0 0 0 1.16 4.28 9.29 9.29 0 0 0 3.04 2.92 14.48 14.48 0 0 0 4.3 1.69 22.47 22.47 0 0 0 5.02.55 19.7 19.7 0 0 0 5.14-.62 12.74 12.74 0 0 0 3.97-1.78 8.45 8.45 0 0 0 2.57-2.73 6.76 6.76 0 0 0 .45-.94 12.25 12.25 0 0 0-8.06-3.04v.32q0 2.08-3.8 2.08a5.52 5.52 0 0 1-3.14-.71 2.82 2.82 0 0 1-1.02-2.48v-1.3zm-15.68-7.04a3.57 3.57 0 0 1 2.96-1.02 3.68 3.68 0 0 1 2.82.88 3.4 3.4 0 0 1 .79 2.36v.23h-7.36a3.9 3.9 0 0 1 .79-2.45z" fill="#FFF" />
    </svg>
  );
}

export function EnebaMark({ size = 20 }: IconProps) {
  return (
    <svg viewBox="0 0 69 69" style={{ width: size, height: size, flexShrink: 0 }}>
      <path fill="#fd5a20" d="M.02 34.72C0 38.71 3.57 39.8 5.33 36.3c2.94-5.87 10.27-8.24 18.69-6.88 7.34 1.19-20.9-16.14-24 5.3z" />
      <path fill="#fdbf45" d="M42.82 14.13a13.79 13.79 0 0 0-5.26-5.72 1.49 1.49 0 0 1 .3-.47 1.8 1.8 0 0 0 .43-1.82 1.52 1.52 0 0 1 .26-1.34 1.72 1.72 0 0 0 .33-1.43 1.49 1.49 0 0 1 .12-.92c.3-.67.69-1.83-.1-2.26-.94-.5-2.17.68-2.65 1.7a1.48 1.48 0 0 1-.75.74 2.58 2.58 0 0 0-1.4 1.52 1.49 1.49 0 0 1-.86.97 2.59 2.59 0 0 0-1.33 1.23 25.7 25.7 0 0 0-14.03 1.78 29.89 29.89 0 0 0-12.75 9.84A26.38 26.38 0 0 0 .02 34.72a5.65 5.65 0 0 1 3-4.01 16.92 16.92 0 0 1 6.27-1.87 43.7 43.7 0 0 1 7.97-.19 64.39 64.39 0 0 1 8.09 1 19.52 19.52 0 0 0 9.2-.27 13.57 13.57 0 0 0 6.2-3.76 11.33 11.33 0 0 0 2.86-5.63 9.33 9.33 0 0 0-.79-5.86z" />
      <path fill="#fa9837" d="M25.35 29.66c10.1 1.92 16.54-3.13 18.07-8.82-7.13 14.87-19.84 4.3-34.78 5-5.05.24-7.99-1.6-2.75-8.88A26.39 26.39 0 0 0 .02 34.72c1.1-7 15.16-6.99 25.33-5.06z" />
      <path fill="#a30011" d="M51.32 6.26c-3.44-2-6.18.54-4.02 3.81 3.6 5.49 1.98 13.01-3.41 19.62-4.7 5.76 24.43-10 7.43-23.43z" />
      <path fill="#f33d96" d="M66.08 33.18c3.64-2.84 3.17-4.46-.5-4.84a29 29 0 0 0-2.3-9.26A26.38 26.38 0 0 0 51.31 6.26a5.64 5.64 0 0 1 1.97 4.6 16.92 16.92 0 0 1-1.52 6.37 43.7 43.7 0 0 1-3.83 7 64.39 64.39 0 0 1-4.93 6.5 19.52 19.52 0 0 0-4.37 8.1 13.57 13.57 0 0 0 .16 7.25 11.33 11.33 0 0 0 3.43 5.3 9.33 9.33 0 0 0 5.48 2.25 14.48 14.48 0 0 0 11.87-5.16 20.46 20.46 0 0 0 2.09-2.8 2.02 2.02 0 0 1 .68-.66c6.37-3.8 7.14-5.9 3.08-6.28 5.66-3.62 5.6-5.47.65-5.55z" />
      <path fill="#e10d66" d="M43.01 30.72c-6.72 7.79-5.57 15.89-1.42 20.06-9.29-13.62 6.23-19.32 13.1-32.6 2.32-4.5 5.38-6.12 9.06 2.07A26.39 26.39 0 0 0 51.32 6.26c5.5 4.47-1.54 16.63-8.3 24.46z" />
      <path fill="#1f9175" d="M50.27 64.85c3.46-2 2.61-5.63-1.3-5.39-6.55.4-12.28-4.74-15.33-12.7C31 39.8 30.17 72.91 50.27 64.84z" />
      <path fill="#7ef4c3" d="M45.3 64.27a16.92 16.92 0 0 1-4.76-4.49 43.7 43.7 0 0 1-4.17-6.8 64.38 64.38 0 0 1-3.19-7.5l-.19-.52c2.17-1.61 2.94-2.89 2.25-3.78-.59-.75-2.24-1.22-5.01-1.37a16.65 16.65 0 0 0-1.9-2.16 13.57 13.57 0 0 0-6.37-3.46 11.33 11.33 0 0 0-6.3.35 9.33 9.33 0 0 0-4.68 3.62 14.24 14.24 0 0 0-1.8 11.65c-1.62 2.23-2.3 3.81-2.08 4.74.25 1.1 1.74 1.3 4.37.63a27.55 27.55 0 0 0 6.82 7.57 29.89 29.89 0 0 0 14.92 6.1 26.38 26.38 0 0 0 17.06-4 5.64 5.64 0 0 1-4.97-.58z" />
      <path fill="#4cd69e" d="M33.18 45.48c-3.41-9.7-11.01-12.74-16.7-11.2 16.44-1.3 13.67 15 21.78 27.57 2.74 4.25 2.63 7.7-6.3 6.83a26.39 26.39 0 0 0 18.31-3.83c-6.6 2.55-13.65-9.6-17.09-19.37z" />
    </svg>
  );
}

export function SearchIcon({ size = 20, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
      <path d="M16.5 16.5L21 21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function HeartIcon({ size = 20, color, filled = false, style }: IconProps) {
  return (
    <svg fill={filled ? 'currentColor' : 'none'} viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <path d="M12 20.25s-7.5-4.35-9.2-9.05A5.15 5.15 0 0 1 12 6.45a5.15 5.15 0 0 1 9.2 4.75c-1.7 4.7-9.2 9.05-9.2 9.05z" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" />
    </svg>
  );
}

export function CartIcon({ size = 20, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <path d="M3 4h2l2.4 10.5a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="9.5" cy="19.5" r="1.5" fill="currentColor" />
      <circle cx="17.5" cy="19.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function UserIcon({ size = 20, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.5 20.5c1.5-3.5 4.3-5 7.5-5s6 1.5 7.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function MenuIcon({ size = 20, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function CashbackPlusIcon({ size = 14, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 16 16" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <circle cx="8" cy="8" r="6.2" stroke="currentColor" strokeWidth="1.4" strokeDasharray="28 5" />
      <path d="M8 5.2v5.6M5.2 8h5.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function InfoCircleIcon({ size = 14, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 16 16" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.3" />
      <path d="M8 7.2v3.6M8 4.9v.4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function WalletIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1" />
      <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4" />
    </svg>
  );
}

export function GemIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <polygon points="6 3 18 3 22 9 12 22 2 9" />
      <line x1="2" y1="9" x2="22" y2="9" />
    </svg>
  );
}

export function GamepadIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <rect x="2" y="6" width="20" height="12" rx="4" />
      <path d="M6 12h4M8 10v4M15 11h.01M18 13h.01" />
    </svg>
  );
}

export function SettingsCogIcon({ size = 18, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export function LogoutIcon({ size = 18, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export function WifiOffIcon({ size = 28, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <line x1="2" y1="2" x2="22" y2="22" />
      <path d="M8.5 16.5a5 5 0 0 1 7 0" />
      <path d="M5 12.859a10 10 0 0 1 5.17-2.69" />
      <path d="M19 12.859a10 10 0 0 0-2.007-1.523" />
      <path d="M2 8.82a15 15 0 0 1 4.177-2.643" />
      <path d="M22 8.82a15 15 0 0 0-11.288-3.764" />
      <line x1="12" y1="20" x2="12.01" y2="20" />
    </svg>
  );
}

export function AlertCircleIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

export function CheckCircleIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function CopyIcon({ size = 16, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <rect width="14" height="14" x="8" y="8" rx="2" ry="2" />
      <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
    </svg>
  );
}

export function KeyIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="m21 2-9.6 9.6M15.5 7.5l3 3L22 7l-3-3" />
    </svg>
  );
}

export function LockIcon({ size = 18, color, style }: IconProps) {
  return (
    <svg fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: size, height: size, flexShrink: 0, color, ...style }}>
      <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function TrustpilotStarIcon({ size = 14, style }: IconProps) {
  return (
    <svg fill="currentColor" viewBox="0 0 24 24" style={{ width: size, height: size, flexShrink: 0, ...style }}>
      <path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8-5.1-4.7 6.9-.8z" />
    </svg>
  );
}

export function QuickCategoryIcon({ id, size = 30 }: { id: string; size?: number }) {
  const s = { width: size, height: size, flexShrink: 0 };
  switch (id) {
    case 'cat-games':
      return (
        <svg fill="none" viewBox="0 0 32 32" style={s}>
          <g stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M9 2h1.75C13.65 2 16 5.226 16 8.125V9m-8 6v4m-2-2h4" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M29.997 19.5v-4.773c0-1.519-.59-2.976-1.64-4.05A5.537 5.537 0 0 0 24.399 9H7.601c-1.486 0-2.91.603-3.96 1.677a5.794 5.794 0 0 0-1.64 4.05V25.7c-.022.93.255 1.84.789 2.594a4.15 4.15 0 0 0 2.165 1.572 3.9 3.9 0 0 0 2.72-.259 4.03 4.03 0 0 0 1.918-1.99l2.758-5.254h7.297l2.681 5.08a4.236 4.236 0 0 0 1.2 1.625 4.11 4.11 0 0 0 1.802.868 3.896 3.896 0 0 0 1.72-.079 3.95 3.95 0 0 0 1.526-.813 4.059 4.059 0 0 0 1.048-1.396A4.148 4.148 0 0 0 30 25.93l-.003-6.43Z" />
            <circle cx="22" cy="17.5" r="0.8" fill="currentColor" />
            <circle cx="25" cy="15.5" r="0.8" fill="currentColor" />
          </g>
        </svg>
      );
    case 'cat-gaming-ecards':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <g stroke="currentColor" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M31.273 18.5V5.706A1.706 1.706 0 0 0 29.567 4H10.802a1.706 1.706 0 0 0-1.706 1.706V9.97m0-.853h22.177M7.368 18.494v3.397M5.67 20.193h3.396" />
            <path strokeLinecap="round" strokeLinejoin="round" d="M18.439 24.437a1.7 1.7 0 0 1 1.326.637l1.854 2.317a3.44 3.44 0 0 0 6.127-2.15v-6.747a3.395 3.395 0 0 0-3.397-3.396H5.671a3.395 3.395 0 0 0-3.399 3.396v6.748a3.44 3.44 0 0 0 6.13 2.152l1.853-2.32a1.697 1.697 0 0 1 1.326-.637h6.858Z" />
          </g>
        </svg>
      );
    case 'cat-egift':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.914 9.97V5.707A1.706 1.706 0 0 1 10.62 4h18.765a1.706 1.706 0 0 1 1.706 1.706V16.5a2 2 0 0 1-2 2h-9.955M8.914 9.117h22.177M15.636 28.29a2.211 2.211 0 0 1-2.21 2.21H4.584c-1.224 0-2.948-.987-2.948-2.21v-9.58a2.21 2.21 0 0 1 2.21-2.21h9.58a2.21 2.21 0 0 1 2.21 2.21v9.58Zm-7-11.79-4.421-4.421m8.842 0-4.42 4.42m-.001.001v14m7-7h-14" />
        </svg>
      );
    case 'cat-emoney':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2">
            <path d="M20.455 16v11.36A3.64 3.64 0 0 1 16.788 31H8.095a3.64 3.64 0 0 1-3.64-3.64V9.333a3.64 3.64 0 0 1 3.64-3.666h7.36m-11 20h16" />
            <path d="M14.62 11.667h-2.71a1.79 1.79 0 0 0-.667 3.449l2.752 1.1a1.789 1.789 0 0 1-.667 3.45H10.62m2-7.994v-1.005m0 9.999v-.994m10.14-7.37a5.003 5.003 0 0 0-3.533-6.12m7.939 5.59a8.584 8.584 0 0 0-6.07-10.514" />
          </g>
        </svg>
      );
    case 'cat-steam':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <path fill="currentColor" d="M16.26 1.778c-7.835 0-14.21 6.374-14.21 14.209 0 7.834 6.375 14.208 14.21 14.208 7.834 0 14.208-6.374 14.208-14.208 0-7.835-6.374-14.21-14.209-14.21Zm0 2.186c6.628 0 12.022 5.394 12.022 12.023S22.888 28.009 16.26 28.009c-5.583 0-10.276-3.831-11.621-9l4.007 1.717a3.268 3.268 0 0 0 3.242 2.912 3.279 3.279 0 0 0 3.28-3.28c0-.034-.01-.068-.011-.102l4.566-3.194a4.363 4.363 0 0 0 4.188-4.354 4.372 4.372 0 0 0-4.372-4.372 4.36 4.36 0 0 0-4.353 4.188L11.99 17.09c-.035 0-.068-.01-.103-.01-.725 0-1.389.242-1.932.64l-5.682-2.436c.366-6.301 5.594-11.32 11.986-11.32Zm3.278 5.465a3.279 3.279 0 1 1 0 6.557 3.279 3.279 0 0 1 0-6.557Zm0 1.093a2.186 2.186 0 1 0 0 4.372 2.186 2.186 0 0 0 0-4.372Zm-7.65 7.65a2.185 2.185 0 1 1 0 4.372 2.181 2.181 0 0 1-1.986-1.28l.856.367a1.643 1.643 0 0 0 2.154-.86 1.639 1.639 0 0 0-.863-2.152l-.796-.342a2.16 2.16 0 0 1 .634-.104Z" />
        </svg>
      );
    case 'cat-steam-gift':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <path stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8.369 11V5.706A1.706 1.706 0 0 1 10.075 4H28.84a1.706 1.706 0 0 1 1.706 1.706V16.5a2 2 0 0 1-2 2H21.09M8.369 9.117h22.177" />
          <path fill="currentColor" d="M9.59 13c-5.237 0-9.5 4.262-9.5 9.5S4.354 32 9.59 32c5.239 0 9.5-4.262 9.5-9.5S14.83 13 9.59 13Zm0 1.461c4.433 0 8.04 3.607 8.04 8.039 0 4.432-3.607 8.038-8.04 8.038-3.732 0-6.87-2.561-7.77-6.017l2.68 1.148a2.185 2.185 0 0 0 2.168 1.946c1.21 0 2.192-.981 2.192-2.192 0-.023-.006-.046-.007-.068l3.053-2.136a2.917 2.917 0 0 0 2.8-2.911 2.923 2.923 0 0 0-2.923-2.923 2.915 2.915 0 0 0-2.91 2.8l-2.137 3.053c-.023 0-.045-.007-.068-.007-.485 0-.929.162-1.292.428l-3.8-1.629c.246-4.213 3.741-7.569 8.015-7.569Z" />
          <circle cx="9.591" cy="22.5" r="8.5" stroke="currentColor" strokeWidth="2" />
        </svg>
      );
    case 'cat-psn':
      return (
        <svg fill="none" viewBox="0 0 34 32" style={s}>
          <path fill="currentColor" fillRule="evenodd" d="M33.029 22.384c-.625.79-2.157 1.355-2.157 1.355L19.48 27.84v-3.024l8.384-2.995c.951-.341 1.098-.824.324-1.078-.772-.254-2.17-.181-3.122.162l-5.586 1.972v-3.14l.322-.108s1.614-.573 3.884-.825c2.27-.25 5.05.034 7.231.863 2.46.779 2.736 1.927 2.112 2.717Zm-12.465-5.15V9.499c0-.909-.167-1.745-1.017-1.982-.652-.21-1.056.397-1.056 1.305v19.37l-5.212-1.657V3.438c2.216.412 5.445 1.387 7.18 1.974 4.415 1.519 5.911 3.41 5.911 7.669 0 4.151-2.557 5.725-5.806 4.153ZM3.715 24.499c-2.524-.712-2.944-2.197-1.793-3.052 1.063-.79 2.871-1.384 2.871-1.384l7.474-2.664v3.037l-5.378 1.929c-.95.341-1.096.825-.324 1.079.772.253 2.17.181 3.122-.161l2.58-.939v2.717c-.164.03-.346.058-.515.087-2.58.422-5.328.246-8.037-.649Z" clipRule="evenodd" />
        </svg>
      );
    case 'cat-xbox':
      return (
        <svg fill="none" viewBox="0 0 33 32" style={s}>
          <path fill="currentColor" d="M15.297 30.137c-2.19-.21-4.405-.995-6.31-2.237-1.595-1.04-1.955-1.468-1.955-2.321 0-1.714 1.886-4.717 5.113-8.14 1.832-1.944 4.385-4.222 4.661-4.16.537.12 4.827 4.302 6.433 6.271 2.54 3.114 3.708 5.663 3.115 6.8-.451.864-3.25 2.552-5.305 3.201-1.694.535-3.92.762-5.752.586Zm-10.42-6.34c-1.325-2.033-1.995-4.034-2.318-6.928-.107-.956-.069-1.503.242-3.464.388-2.445 1.78-5.274 3.455-7.015.713-.74.776-.759 1.645-.466 1.056.355 2.183 1.133 3.93 2.712l1.02.922-.557.684c-2.585 3.174-5.313 7.673-6.342 10.456-.559 1.513-.784 3.032-.544 3.665.163.427.013.268-.53-.566Zm23.27.345c.132-.639-.034-1.812-.422-2.996-.841-2.563-3.651-7.332-6.232-10.574l-.812-1.02.879-.807c1.147-1.053 1.944-1.683 2.804-2.219.678-.423 1.647-.797 2.064-.797.257 0 1.161.938 1.892 1.962 1.13 1.586 1.962 3.508 2.384 5.509.272 1.293.295 4.06.043 5.35-.206 1.058-.64 2.43-1.065 3.362-.318.698-1.11 2.052-1.456 2.493-.179.227-.179.226-.078-.263ZM15.532 5.245c-1.19-.604-3.027-1.253-4.042-1.427a7.408 7.408 0 0 0-1.348-.076c-.837.042-.8-.002.543-.636 1.116-.527 2.048-.837 3.312-1.102 1.422-.299 4.096-.302 5.495-.007 1.512.318 3.292.98 4.295 1.597l.298.183-.684-.034c-1.359-.069-3.34.48-5.467 1.514-.641.312-1.2.562-1.24.554-.04-.007-.563-.262-1.162-.566Z" />
        </svg>
      );
    default:
      return <GemIcon size={size} />;
  }
}

export function GenreIcon({ id, size = 42 }: { id: string; size?: number }) {
  const s = { width: size, height: size, flexShrink: 0 };
  switch (id) {
    case 'genre-adventure':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <rect x="6" y="9" width="28" height="22" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M13 16l6 4 8-5M15 24l3-3 3 3M23 22l4 4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'genre-indie':
      return (
        <svg viewBox="0 0 40 40" style={s}>
          <path fill="currentColor" d="M12 10h3v3h-3zM25 10h3v3h-3zM15 13h3v3h-3zM22 13h3v3h-3zM12 16h16v3H12zM9 19h22v3H9zM6 22h28v3H6zM6 25h3v4H6zM31 25h3v4h-3zM12 25h16v3H12zM13 28h4v3h-4zM23 28h4v3h-4z" />
        </svg>
      );
    case 'genre-sim':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <circle cx="20" cy="20" r="13" stroke="currentColor" strokeWidth="2.5" />
          <circle cx="20" cy="20" r="3" fill="currentColor" />
          <path d="M7.5 18h9.5M23 18h9.5M20 23v10" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 'genre-strategy':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <path d="M10 12l5 5M15 12l-5 5M24 23l6 6M30 23l-6 6M14 27c2-5 6-8 12-10l-3 5 3 2" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'genre-action':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <path d="M10 18l8-4 8 6-6 3 4 7-5-5-6 4 2-6-5-5z" fill="currentColor" />
        </svg>
      );
    case 'genre-rpg':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <path d="M12 11c0 5 3 8 8 8s8-3 8-8c0 0 3 4 3 8 0 6-5 11-11 12-6-1-11-6-11-12 0-4 3-8 3-8z" stroke="currentColor" strokeWidth="2" />
          <path d="M16 19v7l4 3 4-3v-7" fill="currentColor" />
        </svg>
      );
    case 'genre-fps':
      return (
        <svg fill="none" viewBox="0 0 40 40" style={s}>
          <path d="M8 15h20v5H16l-3 8H9l2-8H8v-5z" fill="currentColor" />
        </svg>
      );
    default:
      return <GemIcon size={size} />;
  }
}
