import { useEffect, useState } from 'react';
async function request(path:string,body?:object) {
  const r=await fetch(`/api/account${path}`,{method:body?'POST':'GET',headers:{'Content-Type':'application/json','X-Uptime-Request':'1'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
  const data=await r.json();if(!r.ok)throw new Error(typeof data.detail==='string'?data.detail:'Проверьте введённые данные.');return data;
}
export function EmailSettings() {
  const [email,setEmail]=useState<string|null>(null);
  const [available,setAvailable]=useState(false);
  const [message,setMessage]=useState('');const [error,setError]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{request('/email').then(d=>{setEmail(d.email);setAvailable(d.available);}).catch(e=>setError(e.message));},[]);
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError('');setMessage('');const form=e.currentTarget;try{const d=await request('/email',Object.fromEntries(new FormData(form)));setMessage(d.message);form.reset();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  return <form className="account-card" onSubmit={submit}><h2>Почта для восстановления</h2><p>{email?`Подтверждена: ${email}`:'Привяжите почту, чтобы восстановить доступ, если забудете пароль.'}</p>{!available?<p>Отправка писем ещё не подключена.</p>:<><label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="you@example.com" /></label><label>Текущий пароль<input name="current_password" type="password" autoComplete="current-password" required maxLength={128} /></label><button className="primary" disabled={busy}>{busy?'Отправляем…':'Отправить подтверждение'}</button></>}{error&&<p role="alert" className="account-error">{error}</p>}{message&&<p role="status">{message}</p>}</form>;
}
export function Recovery({page}:{page:string}) {
  const verify=page.startsWith('verify-email');const reset=page.startsWith('reset-password');
  const [token]=useState(()=>new URLSearchParams(page.split('?')[1]||'').get('token')||'');
  const [values,setValues]=useState({password:'',confirmation:''});const [show,setShow]=useState(false);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');const [submitted,setSubmitted]=useState(false);
  // Remove secret from the address bar/history; keep it only in this mounted form.
  useEffect(()=>{if(token)history.replaceState(null,'',`#${verify?'verify-email':'reset-password'}`);},[token,verify]);
  const short=values.password.length>0&&values.password.length<8;
  const mismatch=values.confirmation.length>0&&values.password!==values.confirmation;
  async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();if(short||mismatch)return;setBusy(true);setError('');setMessage('');try{const d=await request(verify?'/email/verify':reset?'/reset-password':'/forgot-password',verify?{token}:reset?{token,...values}:Object.fromEntries(new FormData(e.currentTarget)));setMessage(d.message);setSubmitted(true);setValues({password:'',confirmation:''});}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  return <section className="secondary-page account-page"><h1>{verify?'Подтвердить почту':reset?'Новый пароль':'Восстановить пароль'}</h1><form className="account-card recovery-card" onSubmit={submit}>
    {!submitted&&<>{verify?<p>Нажмите кнопку, чтобы подтвердить почту для восстановления доступа.</p>:reset?<>{(['password','confirmation'] as const).map(k=><label key={k}>{k==='password'?'Новый пароль':'Повторите новый пароль'}<input name={k} type={show?'text':'password'} autoComplete="new-password" required minLength={8} maxLength={128} value={values[k]} onChange={e=>setValues(v=>({...v,[k]:e.target.value}))} aria-invalid={k==='password'?short:mismatch} /></label>)}<button type="button" className="account-link" onClick={()=>setShow(!show)}>{show?'Скрыть пароли':'Показать пароли'}</button>{short&&<p role="alert" className="account-error">Пароль должен содержать не менее 8 символов.</p>}{mismatch&&<p role="alert" className="account-error">Пароли не совпадают.</p>}</>:<><p>Укажите почту, которую вы подтвердили в профиле.</p><label>Email<input name="email" type="email" autoComplete="email" required maxLength={254}/></label></>}
    <button className="primary" disabled={busy||short||mismatch}>{busy?'Подождите…':verify?'Подтвердить почту':reset?'Сохранить пароль':'Отправить ссылку'}</button></>}
    {error&&<p className="account-error" role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
    {(reset||verify)&&error&&<a href={verify?'#profile':'#forgot-password'} className="account-link">Запросить новое письмо</a>}
    <a href="#profile" className="account-link">Вернуться в профиль</a>
  </form></section>;
}
