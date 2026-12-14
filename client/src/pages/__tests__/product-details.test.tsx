/**
 * Product Details Page Tests
 * Tests for individual product display, add to cart, reviews
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import i18next from 'i18next';
import { isolateNumericRanges } from '@shared/i18n/bidi';
import productAr from '@/locales/ar/product.json';
import productEn from '@/locales/en/product.json';
import productCkb from '@/locales/ckb/product.json';

const mockAddItem = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => vi.fn());

// Mock wouter
vi.mock('wouter', () => ({
    useLocation: () => ['/products/test-product', vi.fn()],
    useParams: () => ({ slug: 'test-product' }),
    useRoute: () => [true, { slug: 'test-product' }],
    Link: ({ children, href }: { children: React.ReactNode; href: string }) => (
        <a href={href}>{children}</a>
    ),
}));

// Mock components
vi.mock('@/components/navbar', () => ({
    default: () => <nav data-testid="navbar">Navbar</nav>,
}));

vi.mock('@/components/footer', () => ({
    default: () => <footer data-testid="footer">Footer</footer>,
}));

vi.mock('@/components/whatsapp-widget', () => ({
    WhatsAppWidget: () => <div data-testid="whatsapp-widget">WhatsApp</div>,
}));

vi.mock('@/components/back-to-top', () => ({
    BackToTop: () => <div data-testid="back-to-top">Back to Top</div>,
}));

// Mock contexts
vi.mock('@/contexts/cart-context', () => ({
    useCart: () => ({
        addItem: mockAddItem,
        items: [],
        itemCount: 0
    })
}));

vi.mock('@/contexts/wishlist-context', () => ({
    useWishlist: () => ({
        items: [],
        itemCount: 0,
        addItem: vi.fn(),
        removeItem: vi.fn(),
        isInWishlist: vi.fn(() => false)
    }),
}));

vi.mock('@/contexts/auth-context', () => ({
    useAuth: () => ({ user: null, isAuthenticated: false, isLoading: false }),
}));

vi.mock('@/contexts/comparison-context', () => ({
    useComparison: () => ({
        compareItems: [],
        addToCompare: vi.fn(),
        removeFromCompare: vi.fn(),
        isInCompare: vi.fn(() => false),
        clearCompare: vi.fn()
    }),
}));

vi.mock('@/hooks/use-toast', () => ({
    useToast: () => ({
        toast: mockToast,
    }),
}));

vi.mock('@/lib/tiktok-pixel', () => ({
    ttqViewContent: vi.fn(),
    ttqAddToCart: vi.fn(),
}));

vi.mock('@/lib/meta-pixel', () => ({
    metaTrackViewContent: vi.fn(),
    metaTrackAddToCart: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
    trackViewItem: vi.fn(),
    trackAddToCart: vi.fn(),
}));

vi.mock('@/lib/posthog', () => ({
    phTrackViewContent: vi.fn(),
    phTrackAddToCart: vi.fn(),
    phTrackWhatsAppClick: vi.fn(),
}));

// Mock API
vi.mock('@/lib/api', () => ({
    recordProductView: vi.fn(async () => {}),
    fetchProductBySlug: vi.fn(() => Promise.resolve({
        id: 'test-1',
        name: 'سيفون تغيير ماء',
        slug: 'test-product',
        price: 28000,
        originalPrice: 30000,
        description: 'سيفون عملي لتبديل الماء',
        category: 'معدات',
        brand: 'Houyi',
        stock: 50,
        rating: 4.5,
        reviewCount: 25,
        image: '/images/siphon.jpg',
        images: ['/images/siphon.jpg'],
        hasVariants: true,
        variants: [
            {
                id: 'variant-150',
                label: '1.5 متر',
                price: 28000,
                stock: 10,
                isDefault: true,
            },
            {
                id: 'variant-170',
                label: '1.7 متر',
                price: 32000,
                stock: 8,
            },
        ],
    })),
    fetchProducts: vi.fn(() => Promise.resolve({ products: [], total: 0 })),
    fetchProductVariants: vi.fn(() => Promise.resolve([])),
}));

vi.mock('@/lib/recommendations', () => ({
    fetchFrequentlyBoughtTogether: vi.fn(() => Promise.resolve([])),
    fetchSimilarProducts: vi.fn(() => Promise.resolve([])),
    fetchTrendingProducts: vi.fn(() => Promise.resolve([]))
}));

import ProductDetails from '../product-details';
import { fetchProductBySlug } from '@/lib/api';

const createWrapper = () => {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    return ({ children }: { children: React.ReactNode }) => (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
};

describe('Product Details Page', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mockAddItem.mockResolvedValue(true);
        // Sections now mount reviews on desktop; return the real endpoint shape.
        const fallbackFetch = globalThis.fetch;
        vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
            if (String(input).includes('/reviews')) return Promise.resolve(new Response('[]', { status: 200 }));
            return fallbackFetch(input, init);
        }));
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('should render the product details page', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        expect(document.body).toBeTruthy();
    });

    it('should display product information when loaded', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await waitFor(() => {
            expect(screen.getByRole('main')).toBeInTheDocument();
        }, { timeout: 3000 });
    });

    it('should have add to cart functionality', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await waitFor(() => {
            const buttons = screen.queryAllByRole('button');
            expect(buttons.length).toBeGreaterThan(0);
        }, { timeout: 3000 });
    });

    it('should preserve the selected variant metadata when adding to cart', async () => {
        const user = await import('@testing-library/user-event').then((m) => m.default.setup());

        render(<ProductDetails />, { wrapper: createWrapper() });

        await waitFor(() => {
            expect(screen.getByRole('button', { name: '1.7 متر' })).toBeInTheDocument();
        });

        await user.click(screen.getByRole('button', { name: '1.7 متر' }));
        await user.click(screen.getByRole('button', { name: 'أضف إلى السلة' }));

        expect(mockAddItem).toHaveBeenCalledTimes(1);
        expect(mockAddItem).toHaveBeenCalledWith(
            expect.objectContaining({
                id: 'test-1',
                name: 'سيفون تغيير ماء',
                price: 32000,
                _variantId: 'variant-170',
                _variantLabel: '1.7 متر',
            }),
            1
        );
    });

    it('requires an explicit in-stock variant choice when the default is sold out', async () => {
        const user = await import('@testing-library/user-event').then((m) => m.default.setup());

        vi.mocked(fetchProductBySlug).mockResolvedValueOnce({
            id: 'test-oos-default',
            name: 'اختبار سائل للأمونيا أو النتريت',
            slug: 'c3-1010',
            price: 12000,
            originalPrice: null,
            description: 'اختبار ماء',
            category: 'الفحص والمراقبة',
            brand: 'YEE',
            stock: 4,
            rating: 4.5,
            reviewCount: 2,
            image: '/images/test.jpg',
            images: ['/images/test.jpg'],
            hasVariants: true,
            variants: [
                {
                    id: 'ammonia',
                    label: 'اختبار الأمونيا',
                    price: 12000,
                    stock: 0,
                    isDefault: true,
                },
                {
                    id: 'nitrite',
                    label: 'اختبار النتريت',
                    price: 12000,
                    stock: 4,
                    isDefault: false,
                },
            ],
        } as any);

        render(<ProductDetails />, { wrapper: createWrapper() });

        await screen.findByRole('heading', { level: 1, name: 'اختبار سائل للأمونيا أو النتريت' });
        expect(screen.getByRole('button', { name: 'اختار النسخة أولاً' })).toBeDisabled();
        expect(mockAddItem).not.toHaveBeenCalled();
        await user.click(screen.getByRole('button', { name: 'اختبار النتريت' }));
        await user.click(screen.getByRole('button', { name: 'أضف إلى السلة' }));

        expect(mockAddItem).toHaveBeenCalledWith(
            expect.objectContaining({
                id: 'test-oos-default',
                _variantId: 'nitrite',
                _variantLabel: 'اختبار النتريت',
                price: 12000,
            }),
            1,
        );
    });

    it('previews an unpriced incoming option after a stocked selection without allowing purchase', async () => {
        const { default: userEvent } = await import('@testing-library/user-event');
        const user = userEvent.setup();
        const original = await fetchProductBySlug('test-product');
        if (!original) throw new Error('Missing fixture');
        const product = { ...original, variants: [
            { id: 'ready', label: '1.5 متر', price: 28000, stock: 10, images: ['/images/ready.jpg'] },
            { id: 'pending', label: '2 متر', price: null, stock: 0, priceStatus: 'pending' as const,
              availabilityStatus: 'coming_soon' as const, images: [] },
        ] };
        vi.mocked(fetchProductBySlug).mockResolvedValueOnce(product);
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: product.name });
        await user.click(screen.getByRole('button', { name: /1.5 متر/ }));
        expect(screen.getByRole('button', { name: 'أضف إلى السلة' })).not.toBeDisabled();
        await user.click(screen.getByRole('button', { name: /2 متر.*قريب/ }));
        expect(screen.getAllByText('يحدد لاحقا').length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'أضف إلى السلة' })).not.toBeInTheDocument();
        expect(mockAddItem).not.toHaveBeenCalled();
    });

    it('shows product price without a delivered total and preserves selection after a failed add', async () => {
        const user = await import('@testing-library/user-event').then(m => m.default.setup());
        mockAddItem.mockResolvedValue(false);
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });
        expect(screen.queryByTestId('product-delivered-total')).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: '1.7 متر' }));
        expect(screen.queryByTestId('product-delivered-total')).not.toBeInTheDocument();
        expect(screen.getAllByText(/32,000/).length).toBeGreaterThan(0);
        await user.click(screen.getByRole('button', { name: 'زيادة الكمية' }));
        expect(screen.queryByTestId('product-delivered-total')).not.toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'أضف إلى السلة' }));
        await waitFor(() => expect(screen.getByRole('button', { name: 'أضف إلى السلة' })).toBeEnabled());
        expect(screen.getByRole('button', { name: '1.7 متر' })).toHaveAttribute('aria-pressed', 'true');
        expect(screen.queryByTestId('product-delivered-total')).not.toBeInTheDocument();
    });

    it('should not render a page-level WhatsApp widget', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await waitFor(() => {
            expect(screen.queryByTestId('whatsapp-widget')).not.toBeInTheDocument();
        });
    });

    it('announces incoming stock without changing saved option prices or permitting purchase', async () => {
        const original = await fetchProductBySlug('test-product');
        if (!original) throw new Error('Missing fixture');
        const product = {
            ...original,
            stock: 0,
            specifications: { __availabilityStatus: 'coming_soon', 'المقاسات القادمة': '2 متر' },
            variants: original.variants?.map((variant) => ({ ...variant, stock: 0 })),
        };
        const before = JSON.stringify(product);
        vi.mocked(fetchProductBySlug).mockResolvedValueOnce(product);
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: product.name });
        const incomingButtons = screen.getAllByRole('button', { name: /متر.*قريب/ });
        expect(incomingButtons).toHaveLength(2);
        for (const button of incomingButtons) expect(button).not.toBeDisabled();
        expect(screen.getAllByText(/28,000/).length).toBeGreaterThan(0);
        expect(screen.queryByRole('button', { name: 'أضف إلى السلة' })).not.toBeInTheDocument();
        expect(mockAddItem).not.toHaveBeenCalled();
        expect(JSON.stringify(product)).toBe(before);
    });

    it('does not invent authenticity or warranty claims for a non-YEE product', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        expect(await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' })).toBeInTheDocument();
        expect(screen.queryByText(/أصلي 100%/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/ضمان الجودة/i)).not.toBeInTheDocument();
        expect(screen.getByTestId('product-intro')).toHaveTextContent('سيفون عملي لتبديل الماء');
    });

    const whatsAppLocaleCases = [
        ['ar', '', productAr, 'سيفون 4-6', true],
        ['en', '/en', productEn, 'Siphon 4-6', false],
        ['ckb', '/ckb', productCkb, 'سیفۆن 4-6', true],
    ] as const;

    describe.each(whatsAppLocaleCases)('WhatsApp product links in %s', (locale, prefix, copy, name, rtl) => {
        it.each([
            ['support', 'yee-c5-1144-1a', 5],
            ['askAvailability', 'c3-1010', 0],
        ] as const)('preserves the page URL in the %s prefill', async (cta, slug, stock) => {
            const originalUrl = window.location.href;
            const originalLanguage = i18next.language;
            const originalPostProcess = i18next.options.postProcess;
            // The shared unit-test bootstrap leaves off the app's display formatter.
            i18next.use({ type: 'postProcessor', name: 'pdp-bidi-test', process: isolateNumericRanges });
            i18next.options.postProcess = ['pdp-bidi-test'];
            i18next.addResourceBundle(locale, 'product', copy, true, true);
            await i18next.changeLanguage(locale);
            window.history.replaceState(null, '', prefix + '/products/' + slug + '?variant=1-2%20m#details');
            const pageUrl = window.location.href;
            const original = await fetchProductBySlug('test-product');
            if (!original) throw new Error('Missing fixture');
            vi.mocked(fetchProductBySlug).mockResolvedValueOnce({
                ...original, name, slug, stock, hasVariants: false, variants: [],
            });

            const { unmount } = render(<ProductDetails />, { wrapper: createWrapper() });
            try {
                const link = await screen.findByRole<HTMLAnchorElement>('link', { name: copy.whatsapp[cta] });
                const handoff = new URL(link.href);
                expect(handoff.origin).toBe('https://wa.me');
                const message = handoff.searchParams.get('text');
                const template = cta === 'support' ? copy.whatsapp.message : copy.whatsapp.availabilityMessage;
                const expectedName = rtl ? name.replace('4-6', '\u20664-6\u2069') : name;
                expect(message).toBe(template.replace('{{name}}', expectedName).replace('{{url}}', pageUrl));
            } finally {
                unmount();
                window.history.replaceState(null, '', originalUrl);
                i18next.options.postProcess = originalPostProcess;
                await i18next.changeLanguage(originalLanguage);
            }
        });
    });

    // ---- Phase E: purchase confidence + CTA accessibility ----

    it('surfaces Cash on Delivery, flat shipping fee, and 24/7 support near the CTA', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        expect(screen.getByText(/الدفع عند الاستلام أو إلكترونياً/)).toBeInTheDocument();
        expect(screen.getByText(/التوصيل: 5,000 د.ع لكل العراق/)).toBeInTheDocument();
        expect(screen.getByText(/دعم AQUAVO متوفر 24\/7/)).toBeInTheDocument();
    });

    it('never implies a payment gateway or live fish/plants are sold', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        expect(screen.queryByText(/بطاقة ائتمان|فيزا|ماستركارد/)).not.toBeInTheDocument();
        expect(screen.queryByText(/أسماك حية|نباتات مائية/)).not.toBeInTheDocument();
    });

    it('exposes the add-to-cart button as busy while the request is pending', async () => {
        const user = await import('@testing-library/user-event').then((m) => m.default.setup());
        let resolveAdd: (ok: boolean) => void = () => { };
        mockAddItem.mockImplementation(
            () => new Promise<boolean>((resolve) => { resolveAdd = resolve; })
        );

        render(<ProductDetails />, { wrapper: createWrapper() });
        await user.click(await screen.findByRole('button', { name: '1.5 متر' }));
        const mainCta = await screen.findByRole('button', { name: 'أضف إلى السلة' });

        await user.click(mainCta);

        const busyButtons = await screen.findAllByRole('button', { name: /جاري الإضافة/ });
        expect(busyButtons.length).toBeGreaterThanOrEqual(1);
        for (const button of busyButtons) {
            expect(button).toHaveAttribute('aria-busy', 'true');
        }

        resolveAdd(true);

        await waitFor(() => {
            expect(screen.queryByRole('button', { name: /جاري الإضافة/ })).not.toBeInTheDocument();
        });
    });

    it('groups the quantity stepper under an accessible label and announces changes', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        expect(screen.getByRole('group', { name: 'الكمية:' })).toBeInTheDocument();
        expect(screen.getByText('1')).toHaveAttribute('aria-live', 'polite');
    });

    // ---- WCAG 44x44 touch target regression: quantity stepper must stay 44x44 at desktop widths ----

    it('keeps the quantity decrease control at 44x44 on both mobile and desktop breakpoints', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        const decreaseButton = screen.getByRole('button', { name: 'تقليل الكمية' });
        expect(decreaseButton).toHaveClass('h-11', 'w-11', 'md:h-11', 'md:w-11');
    });

    it('keeps the quantity increase control at 44x44 on both mobile and desktop breakpoints', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        const increaseButton = screen.getByRole('button', { name: 'زيادة الكمية' });
        expect(increaseButton).toHaveClass('h-11', 'w-11', 'md:h-11', 'md:w-11');
    });

    it('disables the decrease control at the minimum quantity and keeps the increase control enabled', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        expect(screen.getByRole('button', { name: 'تقليل الكمية' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'زيادة الكمية' })).not.toBeDisabled();
        expect(screen.getByText('1')).toBeInTheDocument();
    });

    it('increments and decrements the quantity via the stepper controls', async () => {
        const user = await import('@testing-library/user-event').then((m) => m.default.setup());

        render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        const decreaseButton = screen.getByRole('button', { name: 'تقليل الكمية' });
        const increaseButton = screen.getByRole('button', { name: 'زيادة الكمية' });

        await user.click(increaseButton);
        expect(screen.getByText('2')).toBeInTheDocument();

        await user.click(increaseButton);
        expect(screen.getByText('3')).toBeInTheDocument();

        await user.click(decreaseButton);
        expect(screen.getByText('2')).toBeInTheDocument();
        expect(decreaseButton).not.toBeDisabled();

        await user.click(decreaseButton);
        expect(screen.getByText('1')).toBeInTheDocument();
        expect(decreaseButton).toBeDisabled();
    });

    it('allows the product gallery grid item to shrink with many thumbnails on narrow screens', async () => {\n        const { container } = render(<ProductDetails />, { wrapper: createWrapper() });\n        await waitFor(() => {\n            const galleryItem = container.querySelector('.grid.gap-12')?.firstElementChild;\n            expect(galleryItem).toHaveClass('min-w-0');\n        });\n    });\n\n    // ---- Tablet (768px) horizontal-overflow regression ----
    // scrollWidth 970 > clientWidth 753 was caused by the main gallery/info
    // grid activating two columns at `md` (768px), before there was room for
    // both columns. The fix defers the two-column layout to `lg` (desktop).

    it('does not activate the main gallery/info grid at the tablet (md) breakpoint', async () => {
        const { container } = render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        const mainGrid = container.querySelector('.grid.gap-12');
        expect(mainGrid).toBeInTheDocument();
        expect(mainGrid).not.toHaveClass('md:grid-cols-2');
    });

    it('activates the main gallery/info grid at the desktop (lg) breakpoint', async () => {
        const { container } = render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        const mainGrid = container.querySelector('.grid.gap-12');
        expect(mainGrid).toBeInTheDocument();
        expect(mainGrid).toHaveClass('lg:grid-cols-2');
    });

    it('does not hide tablet overflow behind overflow-x-hidden on the PDP container', async () => {
        const { container } = render(<ProductDetails />, { wrapper: createWrapper() });
        await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' });

        expect(container.querySelector('.overflow-x-hidden')).not.toBeInTheDocument();
    });

    it('keeps the PDP h1, main landmark, variant selector, and Add-to-Cart button present', async () => {
        render(<ProductDetails />, { wrapper: createWrapper() });

        expect(await screen.findByRole('heading', { level: 1, name: 'سيفون تغيير ماء' })).toBeInTheDocument();
        expect(screen.getByRole('main')).toBeInTheDocument();
        expect(screen.getByRole('button', { name: '1.7 متر' })).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'اختار النسخة أولاً' })).toBeDisabled();
    });
});
