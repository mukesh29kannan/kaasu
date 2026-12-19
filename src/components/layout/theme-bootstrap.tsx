import type { ThemePreference } from '@/types/finance';

/** Runs before first paint: applies validated theme, syncs iOS theme-color, and activates native PWA cold-launch splash. */
export function ThemeBootstrap({ preference }: { preference?: ThemePreference }) {
  const initial =
    preference === 'light' || preference === 'dark' || preference === 'system' ? preference : null;
  return (
    <script
      suppressHydrationWarning
      dangerouslySetInnerHTML={{
        __html: `(()=>{const root=document.documentElement;let p=${JSON.stringify(initial)};try{p=p||localStorage.getItem('theme');}catch{}if(p!=='light'&&p!=='dark'&&p!=='system')p='dark';const resolved=p==='system'?(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'):p;const bg=resolved==='light'?'#f5f5f5':'#0a0a0a';root.classList.remove('light','dark');root.classList.add(resolved);root.style.colorScheme=resolved;root.style.backgroundColor=bg;root.dataset.kaasuTheme=p;const meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute('content',bg);if(${initial !== null}){try{localStorage.setItem('theme',p)}catch{}}if(${initial === null}){try{const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;if(standalone&&!sessionStorage.getItem('kaasu:launched')){root.dataset.kaasuLaunch='active';setTimeout(()=>{if(root.dataset.kaasuLaunch==='active')delete root.dataset.kaasuLaunch;},3500);}}catch{}}})();`,
      }}
    />
  );
}
