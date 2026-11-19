import { useRef, useState } from 'react';
import { EmailSettings } from './Recovery';
import { ChangePassword } from './ChangePassword';
import { scenarios } from './scenarios';
export type AccountData = {user:{id:string;username:string;name:string};progress:Record<string,{date:string}>};
export async function accountRequest(path='',method='GET',body?:object):Promise<AccountData> {
  const response=await fetch(`/api/account${path}`,{method,headers:{'Content-Type':'application/json','X-Uptime-Request':'1'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
  const data=await response.json();
  if(!response.ok) throw Object.assign(new Error(typeof data.detail==='string'?data.detail:'Проверьте введённые данные.'),{status:response.status});
  return data;
}
export function Account({data,onChange,afterLogin}:{data:AccountData|null;onChange:(data:AccountData|null)=>void;afterLogin?:()=>void}) {
  const [register,setRegister]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('');
  const [usernameError,setUsernameError]=useState('');
  const [passwordError,setPasswordError]=useState('');
  const [showPassword,setShowPassword]=useState(false);
  const [showConfirmation,setShowConfirmation]=useState(false);
  const [confirmationError,setConfirmationError]=useState('');
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmationRef = useRef<HTMLInputElement>(null);
  function validateConfirmation(complete = false) {
    const input = confirmationRef.current;
    if (!input) return true;
    const message = !input.value
      ? (complete ? 'Повторите пароль.' : '')
      : input.value !== passwordRef.current?.value ? 'Пароли не совпадают.' : '';
    input.setCustomValidity(message);
    setConfirmationError(message);
    return !message;
  }
  function validatePassword(input: HTMLInputElement) {
    const message = !input.value ? 'Введите пароль.' : input.value.length < 8 ? 'Пароль должен содержать не менее 8 символов.' : '';
    input.setCustomValidity(message);
    setPasswordError(message);
    validateConfirmation();
  }
  function validateUsername(input: HTMLInputElement, complete = false) {
    const value = input.value;
    const message = value && !/^[a-zA-Z0-9_.-]+$/.test(value)
      ? 'Используйте латинские буквы, цифры, точку, дефис или подчёркивание.'
      : complete && !value ? 'Введите логин.'
      : (complete || !!usernameError) && value.length < 3 ? 'Логин должен содержать не менее 3 символов.'
      : '';
    input.setCustomValidity(message);
    setUsernameError(message);
  }
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (register && !data && !validateConfirmation(true)) {
      confirmationRef.current?.focus();
      return;
    }
    setBusy(true);setError('');setNotice('');
    const values=Object.fromEntries(new FormData(event.currentTarget));
    delete values.passwordConfirmation;
    try {const result=await accountRequest(data?'':register?'/register':'/login',data?'PATCH':'POST',values);onChange(result);if(data)setNotice('Имя сохранено');else afterLogin?.();}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  async function logout(){setBusy(true);setError('');try{await accountRequest('/logout','POST');sessionStorage.removeItem('uptime-local-session-v1');onChange(null);}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
  return <section className="secondary-page account-page">
    <div className="eyebrow">ВАША ПРАКТИКА · ВАШ РЕЗУЛЬТАТ</div>
    <h1>{data?'Мой профиль':register?'Создать профиль':'С возвращением'}</h1>
    <p className="intro">{data?'Решённые задания сохранены на сервере. Продолжайте с любого устройства.':'Войдите, чтобы запускать Linux-задания и сохранять результаты прохождения.'}</p>
    <div className="account-grid"><div className="account-settings"><form className="account-card" onSubmit={submit}>
      {data&&<div className="account-identity"><span className="avatar">{data.user.name.slice(0,2).toUpperCase()}</span><div><strong>{data.user.name}</strong><small>@{data.user.username}</small></div></div>}
      {(register||data)&&<label>Ваше имя<input name="name" autoComplete="name" required maxLength={60} defaultValue={data?.user.name} placeholder="Как к вам обращаться" /></label>}
      {!data&&<><label>Логин<input name="username" autoComplete="username" required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_.\-]+" placeholder="Например, linux_student" aria-invalid={!!usernameError} aria-describedby={usernameError ? 'username-error' : undefined} onChange={e=>validateUsername(e.currentTarget)} onBlur={e=>validateUsername(e.currentTarget, true)} onInvalid={e=>{e.preventDefault();validateUsername(e.currentTarget,true);e.currentTarget.focus();}} />{usernameError&&<small id="username-error" role="alert" className="account-error">{usernameError}</small>}</label><label htmlFor="account-password">Пароль</label><div className="password-field"><input ref={passwordRef} id="account-password" name="password" type={showPassword?'text':'password'} autoComplete={register?'new-password':'current-password'} required minLength={8} maxLength={128} placeholder="Не менее 8 символов" aria-invalid={!!passwordError} aria-describedby={passwordError?'password-error':undefined} onChange={e=>validatePassword(e.currentTarget)} onBlur={e=>validatePassword(e.currentTarget)} onInvalid={e=>{e.preventDefault();validatePassword(e.currentTarget);}} /><button type="button" className="password-toggle" aria-label={showPassword?'Скрыть пароль':'Показать пароль'} aria-controls="account-password" onClick={()=>setShowPassword(!showPassword)}>{showPassword?'Скрыть':'Показать'}</button></div>{passwordError&&<small id="password-error" role="alert" className="account-error">{passwordError}</small>}</>}
      {register&&!data&&<>
        <label htmlFor="account-password-confirmation">Повторите пароль</label>
        <div className="password-field">
          <input ref={confirmationRef} id="account-password-confirmation" name="passwordConfirmation" type={showConfirmation?'text':'password'} autoComplete="new-password" required maxLength={128} placeholder="Введите пароль ещё раз" aria-invalid={!!confirmationError} aria-describedby={confirmationError?'password-confirmation-error':undefined} onChange={()=>validateConfirmation()} onBlur={()=>validateConfirmation(true)} onInvalid={e=>{e.preventDefault();validateConfirmation(true);}} />
          <button type="button" className="password-toggle" aria-label={showConfirmation?'Скрыть повтор пароля':'Показать повтор пароля'} aria-controls="account-password-confirmation" onClick={()=>setShowConfirmation(!showConfirmation)}>{showConfirmation?'Скрыть':'Показать'}</button>
        </div>
        {confirmationError&&<small id="password-confirmation-error" role="alert" className="account-error">{confirmationError}</small>}
      </>}
      {error&&<p role="alert" className="account-error">{error}</p>}{notice&&<p role="status">{notice}</p>}
      <button className="primary" disabled={busy}>{busy?'Сохраняем…':data?'Сохранить имя':register?'Создать профиль':'Войти'}</button>
      {data?<button type="button" className="account-link" disabled={busy} onClick={()=>void logout()}>Выйти из профиля</button>:<button type="button" className="account-link" disabled={busy} onClick={()=>{setRegister(!register);setError('');setConfirmationError('');setShowConfirmation(false);setShowPassword(false);}}>{register?'Уже есть профиль? Войти':'Нет профиля? Зарегистрироваться'}</button>}
      {!data&&!register&&<a href="#forgot-password" className="account-link">Забыли пароль?</a>}
    </form>{data&&<><EmailSettings /><ChangePassword /></>}</div><div className="account-card"><h2>{data?'Ваши достижения':'Прогресс, который остаётся с вами'}</h2><div className="account-total">{data?Object.keys(data.progress).length:'0'} <span>/ {scenarios.length}</span></div><p>заданий успешно проверено</p><div className="progress-track"><span style={{width:`${data?Object.keys(data.progress).length/scenarios.length*100:0}%`}} /></div>
    {data&&scenarios.filter(s=>data.progress[s.id]).map(s=><a className="account-result" key={s.id} href={`#lab/${s.id}`}><strong>{s.title}</strong><small>{new Date(data.progress[s.id].date).toLocaleDateString('ru-RU')}</small></a>)}
    {(!data||!Object.keys(data.progress).length)&&<p>После успешной проверки здесь появятся решённые задания и даты прохождения.</p>}
    {data&&<a href="#path" className="account-link">Продолжить обучение →</a>}
    </div></div>
  </section>;
}
