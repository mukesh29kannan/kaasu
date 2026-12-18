import type { ThemePreference } from '@/types/finance';

/** Runs before the associated UI is painted; only a validated appearance value is serialized. */
export function ThemeBootstrap({ preference }: { preference?: ThemePreference }) {
  const initial =
    preference === 'light' || preference === 'dark' || preference === 'system' ? preference : null;
  return (
    <script
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `(()=>{const root=document.documentElement;let p=${JSON.stringify(initial)};try{p=p||localStorage.getItem('theme');}catch{}if(p!=='light'&&p!=='dark'&&p!=='system')p='dark';const resolved=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;root.classList.remove('light','dark');root.classList.add(resolved);root.style.colorScheme=resolved;root.dataset.kaasuTheme=p;if(${initial !== null}){try{localStorage.setItem('theme',p)}catch{}}})();`,
      }}
    />
  );
}
