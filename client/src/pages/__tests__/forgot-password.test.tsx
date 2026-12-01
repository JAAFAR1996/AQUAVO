/**
 * Forgot Password Page Tests
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';
import copy from '../../locales/ar/account.json';

vi.mock('wouter', () => ({
    useLocation: () => ['/forgot-password', vi.fn()],
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

vi.mock('@/components/navbar', () => ({
    default: () => <nav data-testid="navbar">Navbar</nav>,
}));

vi.mock('@/components/footer', () => ({
    default: () => <footer data-testid="footer">Footer</footer>,
}));

vi.mock('@/hooks/use-toast', () => ({
    useToast: () => ({ toast: vi.fn() }),
}));

vi.mock('framer-motion', () => ({
    motion: {
        div: ({ children, ...props }: any) => <div {...props}>{children}</div>,
    },
}));

// Mock fetch for password reset request
global.fetch = vi.fn(() =>
    Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ success: true }),
    })
) as unknown as typeof fetch;

import ForgotPassword from '../forgot-password';

describe('Forgot Password Page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('Rendering', () => {
        it('should render forgot password page', () => {
            render(<ForgotPassword />);
            expect(document.body).toBeTruthy();
        });

        it('should display email input', () => {
            render(<ForgotPassword />);
            expect(screen.getByLabelText('البريد الإلكتروني')).toBeInTheDocument();
        });

        it('should display submit button', () => {
            render(<ForgotPassword />);
            const buttons = screen.getAllByRole('button');
            expect(buttons.length).toBeGreaterThan(0);
        });

        it('should have link to login page', () => {
            render(<ForgotPassword />);
            expect(screen.getByText(/تسجيل الدخول/)).toBeInTheDocument();
        });
    });

    describe('Form Interaction', () => {
        it('should update email input value', async () => {
            const user = userEvent.setup();
            render(<ForgotPassword />);

            const emailInput = screen.getByLabelText('البريد الإلكتروني');
            await user.type(emailInput, 'test@example.com');

            expect(emailInput).toHaveValue('test@example.com');
        });

        it('keeps the same generic accepted state for a known or unknown email', async () => {
            vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: 'If account exists, email sent' }), { status: 200 }));
            const user = userEvent.setup();
            render(<ForgotPassword />);
            await user.type(screen.getByLabelText('البريد الإلكتروني'), 'unknown@example.com');
            await user.click(screen.getByRole('button', { name: copy['forgot-password'].s14 }));
            await screen.findByText(copy['forgot-password'].s6);
            expect(screen.getByText(copy['forgot-password'].s8)).toBeInTheDocument();
            expect(screen.queryByLabelText('البريد الإلكتروني')).not.toBeInTheDocument();
        });

        it.each([429, 503])('does not present a sent email after HTTP %s', async (status) => {
            vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ message: 'Private server details' }), { status }));
            const user = userEvent.setup();
            render(<ForgotPassword />);
            await user.type(screen.getByLabelText('البريد الإلكتروني'), 'unknown@example.com');
            await user.click(screen.getByRole('button', { name: copy['forgot-password'].s14 }));
            await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(status === 429 ? copy['forgot-password'].rateLimit : copy['forgot-password'].failure));
            expect(screen.getByLabelText('البريد الإلكتروني')).toHaveValue('unknown@example.com');
            expect(screen.queryByText(copy['forgot-password'].s6)).not.toBeInTheDocument();
            expect(document.body).not.toHaveTextContent('Private server details');
        });

        it('keeps the email form retryable after a network failure', async () => {
            vi.mocked(fetch).mockRejectedValue(new Error('Network unavailable'));
            const user = userEvent.setup();
            render(<ForgotPassword />);
            await user.type(screen.getByLabelText('البريد الإلكتروني'), 'unknown@example.com');
            await user.click(screen.getByRole('button', { name: copy['forgot-password'].s14 }));
            await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(copy['forgot-password'].failure));
            expect(screen.getByRole('button', { name: copy['forgot-password'].s14 })).toBeEnabled();
            expect(screen.queryByText(copy['forgot-password'].s6)).not.toBeInTheDocument();
        });
    });

    describe('Accessibility', () => {
        it('should have main content area', () => {
            render(<ForgotPassword />);
            expect(screen.getByRole('main')).toBeInTheDocument();
        });

        it('should have proper heading structure', () => {
            render(<ForgotPassword />);
            expect(screen.getByText('نسيت كلمة المرور؟')).toBeInTheDocument();
        });
    });
});
