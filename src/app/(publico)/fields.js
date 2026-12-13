export default function Fields({ email = true }) {
  return <>
    {email && <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>}
    <label>Senha<input name="password" type="password" required minLength={8} autoComplete={email ? 'on' : 'current-password'} /></label>
  </>;
}
