import { useState, type FormEvent } from 'react'
import { supabase } from './supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    // On success, App's auth listener swaps this screen out.
    if (error) setError(error.message)
    setBusy(false)
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center p-5">
      <form onSubmit={handleSubmit} className="glass flex flex-col gap-4 rounded-3xl p-6">
        <h1 className="text-xl font-semibold">Daily Tracker</h1>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-zinc-600">Email</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="glass-input h-12 rounded-2xl px-4 text-base"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-zinc-600">Password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="glass-input h-12 rounded-2xl px-4 text-base"
          />
        </label>
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button type="submit" disabled={busy} className="glass-btn-primary mt-1 h-12 rounded-2xl font-medium">
          {busy ? 'Logging in…' : 'Log in'}
        </button>
      </form>
    </main>
  )
}
