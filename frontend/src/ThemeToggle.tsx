import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
export function ThemeToggle() {
  const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==='dark');
  useEffect(()=>{
    const media=matchMedia('(prefers-color-scheme: dark)');
    const sync=()=>{
      let saved:string|null=null;
      try {saved=localStorage.getItem('uptime-theme');} catch { /* Optional storage. */ }
      setDark(saved==='dark'||(saved!=='light'&&media.matches));
    };
    media.addEventListener('change',sync); window.addEventListener('storage',sync);
    return ()=>{media.removeEventListener('change',sync);window.removeEventListener('storage',sync);};
  },[]);
  useEffect(()=>{
    document.documentElement.dataset.theme=dark?'dark':'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',dark?'#111a18':'#f7f8fa');
  },[dark]);
  const label=dark?'Включить светлую тему':'Включить тёмную тему';
  return <button className="icon-button theme-toggle" aria-label={label} title={label} onClick={()=>{setDark(!dark);try{localStorage.setItem('uptime-theme',dark?'light':'dark');}catch{/* Theme works without storage. */}}}>{dark?<Sun size={19}/>:<Moon size={19}/>}</button>;
}
