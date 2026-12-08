import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DorkBuilderPanel } from '@/components/discovery/DorkBuilderPanel'
import { ToastProvider } from '@/components/ui/ToastProvider'

describe('DorkBuilderPanel', () => {
  it('compiles structured dork operators into a live query string', () => {
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <DorkBuilderPanel />
        </ToastProvider>
      </QueryClientProvider>,
    )

    const siteInput = screen.getByPlaceholderText('e.g. linear.app')
    fireEvent.change(siteInput, { target: { value: 'resend.com' } })

    expect(screen.getByText(/site:resend\.com/)).toBeInTheDocument()
  })

  it('applies preset dork templates cleanly', () => {
    const queryClient = new QueryClient()
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <DorkBuilderPanel />
        </ToastProvider>
      </QueryClientProvider>,
    )

    const presetBtn = screen.getByText('FinTech Revenue & Growth')
    fireEvent.click(presetBtn)

    expect(screen.getByText(/"Head of Growth"/)).toBeInTheDocument()
    expect(screen.getByText(/"FinTech"/)).toBeInTheDocument()
  })
})
