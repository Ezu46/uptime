import { useState } from 'react';
import { accountRequest } from './Account';

export function ChangePassword() {
  const [values, setValues] = useState({current_password:'',new_password:'',confirmation:''});
  const [visible, setVisible] = useState<Record<string,boolean>>({});
  const [touched, setTouched] = useState<Record<string,boolean>>({});
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState(false);
  const errors = {
    current_password: !values.current_password ? 'Введите текущий пароль.' : '',
    new_password: values.new_password.length < 8 ? 'Пароль должен содержать не менее 8 символов.' : values.new_password === values.current_password ? 'Новый пароль должен отличаться от текущего.' : '',
    confirmation: !values.confirmation ? 'Повторите новый пароль.' : values.confirmation !== values.new_password ? 'Пароли не совпадают.' : '',
  };
  async function submit(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(''); setSuccess(false);
    setTouched({current_password:true,new_password:true,confirmation:true});
    if(Object.values(errors).some(Boolean)) return;
    setBusy(true);
    try {
      await accountRequest('/password','POST',values);
      setValues({current_password:'',new_password:'',confirmation:''});
      setTouched({}); setVisible({}); setSuccess(true);
    } catch(e) {setError((e as Error).message);} finally {setBusy(false);}
  }
  return <form className="account-card" onSubmit={submit} noValidate>
    <h2>Сменить пароль</h2>
    <p>После смены пароля входы на других устройствах завершатся. Ваш прогресс сохранится.</p>
    {(['current_password','new_password','confirmation'] as const).map(key=>{
      const label = key==='current_password'?'Текущий пароль':key==='new_password'?'Новый пароль':'Повторите новый пароль';
      const message = touched[key] ? errors[key] : '';
      return <div className="password-setting" key={key}>
        <label htmlFor={`change-${key}`}>{label}</label>
        <div className="password-field">
          <input id={`change-${key}`} name={key} type={visible[key]?'text':'password'} autoComplete={key==='current_password'?'current-password':'new-password'} required maxLength={128} minLength={key==='current_password'?1:8} value={values[key]} disabled={busy} aria-invalid={!!message} aria-describedby={message?`change-${key}-error`:undefined} onBlur={()=>setTouched(t=>({...t,[key]:true}))} onChange={e=>{setValues(v=>({...v,[key]:e.target.value}));setTouched(t=>({...t,[key]:true}));setError('');setSuccess(false);}} />
          <button type="button" className="password-toggle" disabled={busy} aria-label={`${visible[key]?'Скрыть':'Показать'}: ${label.toLowerCase()}`} aria-controls={`change-${key}`} onClick={()=>setVisible(v=>({...v,[key]:!v[key]}))}>{visible[key]?'Скрыть':'Показать'}</button>
        </div>
        {message&&<small id={`change-${key}-error`} className="account-error" role="alert">{message}</small>}
      </div>;
    })}
    {error&&<p role="alert" className="account-error">{error}</p>}
    {success&&<p role="status">Пароль изменён. На этом устройстве вы остались в профиле.</p>}
    <button className="primary" disabled={busy}>{busy?'Сохраняем…':'Изменить пароль'}</button>
  </form>;
}
