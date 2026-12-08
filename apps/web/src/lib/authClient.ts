import { createAuthClient } from 'better-auth/react'

const apiBaseUrl = import.meta.env.VITE_API_URL || window.location.origin

export const authClient = createAuthClient({
  baseURL: apiBaseUrl,
})

export const { useSession, signIn, signUp, signOut } = authClient
