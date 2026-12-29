import { useState, useEffect } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { Archive, Package, Search, Eye, AlertTriangle, ReceiptText, RotateCcw, Trash2, XCircle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { addCsrfHeader } from "@/lib/csrf";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { OrderReturnAdjustmentModal } from "@/components/admin/order-return-adjustment-modal";
import { OrderShipCarrierDialog } from "@/components/admin/order-ship-carrier-dialog";
import { OrderFulfillmentPanel } from "@/components/admin/fulfillment";
import { useTranslation } from "react-i18next";
import { getOrderPaymentPresentation } from "@shared/order-payment-presentation";
import type { OrderListProfit } from "@shared/order-list-profit";

interface OrderItem {
  productId: string;
  productName: string;
  productSlug?: string | null;
  quantity: number;
  price: number;
  priceAtPurchase?: number | string;
  variantId?: string;
  variantLabel?: string;
  image?: string;
}

interface ShippingAddress {
  addressLine1?: string;
  city?: string;
  country?: string;
  [key: string]: string | undefined;
}

interface Order {
  id: string;
  userId: string;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  total: number;
  totalAmount?: number;
  roundedTotal?: number;
  status: string;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  paymentRecordStatus?: string | null;
  shippingAddress?: string | ShippingAddress;
  trackingNumber?: string;
  orderNumber?: string;
  shippingCost?: number;
  boxCost?: number;
  discountTotal?: number;
  couponId?: string;
  pointsUsed?: number;
  cashbackUsed?: number;
  pointsDiscount?: number;
  pointsEarned?: number;
  roundingCashback?: number;
  notes?: string;
  codReceived?: boolean;
  listProfit?: OrderListProfit;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

const ORDER_STATUSES = {
  pending_payment: { label: "بانتظار تأكيد الدفع الإلكتروني", color: "bg-amber-500 hover:bg-amber-600 text-black" },
  payment_review: { label: "الدفع مؤكد — مراجعة المخزون ⚠️", color: "bg-fuchsia-600 hover:bg-fuchsia-700 text-white" },
  pending: { label: "قيد الانتظار", color: "bg-red-500 hover:bg-red-600" },
  confirmed: { label: "تم التأكيد", color: "bg-blue-500 hover:bg-blue-600" },
  processing: { label: "جاري التجهيز", color: "bg-yellow-500 hover:bg-yellow-600 text-black" },
  shipped: { label: "عند شركة النقل 🚚", color: "bg-orange-500 hover:bg-orange-600 text-white" },
  delivered: { label: "تم التوصيل ✅", color: "bg-green-500 hover:bg-green-600" },
  rejected: { label: "رفض الاستلام ❌", color: "bg-red-600 hover:bg-red-700" },
  returned: { label: "تم الاسترجاع 📦", color: "bg-purple-500 hover:bg-purple-600 text-white" },
  cancelled: { label: "ملغي", color: "bg-gray-500 hover:bg-gray-600" },
  rejected_returned: { label: "رجع للبائع", color: "bg-orange-600 hover:bg-orange-700" },
  rejected_carrier:  { label: "بقي بالشركة", color: "bg-rose-700 hover:bg-rose-800" },
};

const PAYMENT_LOCKED_STATUSES = new Set(["pending_payment", "payment_review"]);

const PRODUCT_IMAGE_PLACEHOLDER = "/placeholder-product.svg";

const CANCELLABLE_STATUSES = new Set(["pending_payment", "pending", "confirmed", "processing"]);

const ARCHIVABLE_STATUSES = new Set([
  "delivered",
  "returned",
  "cancelled",
  "rejected_returned",
]);

/** Parse shippingAddress whether it's a JSON string or an object */
const parseShippingAddress = (addr: string | ShippingAddress | undefined): string => {
  if (!addr) return "";
  if (typeof addr === "string") {
    try {
      const parsed = JSON.parse(addr) as ShippingAddress;
      const parts = [parsed.addressLine1, parsed.city, parsed.country].filter(Boolean);
      return parts.length > 0 ? parts.join(" - ") : addr;
    } catch {
      return addr;
    }
  }
  const parts = [addr.addressLine1, addr.city, addr.country].filter(Boolean);
  return parts.length > 0 ? parts.join(" - ") : "";
};

const PROFIT_CAPTIONS: Partial<Record<OrderListProfit["kind"], string>> = {
  estimated: "تقديري",
  expected: "متوقع",
};

/** Profit after product cost, packaging and any delivery the shop paid for. */
function OrderListProfitCell({ profit }: { profit?: OrderListProfit }) {
  if (profit?.kind === "unknown") return <span className="text-xs text-muted-foreground">كلفة المنتج ناقصة</span>;
  if (!profit || profit.amount == null) return <span className="text-muted-foreground text-sm">—</span>;
  const amount = Math.round(profit.amount);
  const caption = PROFIT_CAPTIONS[profit.kind];
  const color = amount < 0 ? "text-red-500" : profit.kind === "recorded" ? "text-green-500" : "text-foreground";
  return (
    <div title="بعد خصم كلفة المنتج والتغليف والتوصيل المجاني. الإعلانات غير مخصومة.">
      <span className={`${color} font-semibold whitespace-nowrap`}>
        <bdi dir="ltr">{amount > 0 ? "+" : ""}{amount.toLocaleString("en-US")}</bdi> د.ع
      </span>
      {caption && (
        <p className="text-xs text-muted-foreground">
          {caption}{profit.packagingIncluded ? "" : "، بدون التغليف"}
        </p>
      )}
    </div>
  );
}

const getDisplayTotal = (order: Order) => {
  if (order.roundedTotal !== undefined && order.roundedTotal !== null) {
    return Number(order.roundedTotal);
  }
  const rawTotal = Number(order.totalAmount ?? order.total ?? 0);
  return Math.ceil(rawTotal / 250) * 250;
};

export function OrdersManagement() {
  const { t } = useTranslation("orders");
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("active");
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const selectedPayment = selectedOrder ? getOrderPaymentPresentation(selectedOrder) : null;
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const { toast } = useToast();

  // Confirmation state for delivery and rejection
  const [deliverOrderId, setDeliverOrderId] = useState<string | null>(null);
  const [rejectOrderId, setRejectOrderId] = useState<string | null>(null);
  const [rejectStep, setRejectStep] = useState(0);
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [archiveOrderId, setArchiveOrderId] = useState<string | null>(null);
  const [purgeOrderId, setPurgeOrderId] = useState<string | null>(null);
  const [purgingOrderId, setPurgingOrderId] = useState<string | null>(null);

  // Return adjustment modal state
  const [returnAdjustOrder, setReturnAdjustOrder] = useState<Order | null>(null);

  // Return events for the currently-viewed order detail
  interface ReturnEventSummary {
    id: string;
    type: string;
    status: string;
    note: string | null;
    refundAmount: number;
    deliveryCostLoss: number;
    returnShippingCost: number;
    packagingLoss: number;
    productWriteOffAmount: number;
    cogsLoss: number;
    createdAt: string;
  }

  const EVENT_TYPE_LABELS: Record<string, string> = {
    rejected_delivery: "رفض الاستلام",
    partial_return: "راجع جزئي",
    customer_return: "استرجاع كامل",
    damaged_return: "منتج تالف",
    cancelled_before_shipping: "إلغاء قبل الشحن",
    failed_delivery: "فشل التوصيل",
    cancelled_after_shipping: "إلغاء بعد الشحن",
    lost_package: "طرد مفقود",
  };

  const EVENT_STATUS_LABELS: Record<string, string> = {
    recorded: "قيد المراجعة",
    verified: "معتمدة",
    disputed: "مستبعدة",
  };

  const [detailReturnEvents, setDetailReturnEvents] = useState<ReturnEventSummary[]>([]);
  const [voidDetailConfirm, setVoidDetailConfirm] = useState<{ id: string; fromStatus: string; note: string } | null>(null);

  const detailReturnCount = detailReturnEvents.length;

  const qc = useQueryClient();

  const refreshDetailEvents = (orderId: string) => {
    fetch(`/api/admin/accounting/return-events?orderId=${orderId}&period=year&status=verified`, { credentials: "include" })
      .then((r) => r.ok ? r.json() : { data: [] })
      .then((d: { data: ReturnEventSummary[] }) => setDetailReturnEvents(d.data ?? []))
      .catch(() => {});
  };

  const voidDetailMutation = useMutation({
    mutationFn: async ({ id, note }: { id: string; note?: string }) => {
      const r = await fetch(`/api/admin/accounting/return-events/${id}/status`, {
        method: "PATCH",
        headers: addCsrfHeader({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ status: "disputed", note: note || "تم مسح التعديل من الأدمن" }),
      });
      if (!r.ok) throw new Error("فشل");
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "تم مسح التعديل", description: "التعديل أصبح مستبعداً ولن يدخل في الحسابات" });
      qc.invalidateQueries({ queryKey: ["return-events"] });
      setVoidDetailConfirm(null);
      if (selectedOrder) refreshDetailEvents(selectedOrder.id);
    },
    onError: () => {
      toast({ title: "خطأ", description: "فشل مسح التعديل", variant: "destructive" });
    },
  });

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (!selectedOrder || !isDetailOpen) { setDetailReturnEvents([]); return; }
    refreshDetailEvents(selectedOrder.id);
  }, [selectedOrder?.id, isDetailOpen]);

  const fetchOrders = async () => {
    try {
      const response = await fetch("/api/admin/orders?includeArchived=1", {
        credentials: "include",
        cache: "no-store",
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          toast({ title: "غير مصرح", description: "يرجى تسجيل الدخول كمدير", variant: "destructive" });
          setOrders([]);
          setLoading(false);
          return;
        }
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      const data = await response.json();
      setOrders(data || []);
      setLoading(false);
    } catch (error) {
      console.error("Error fetching orders:", error);
      toast({ title: "خطأ", description: "فشل تحميل الطلبات.", variant: "destructive" });
      setLoading(false);
    }
  };

  const handleStatusChange = async (orderId: string, newStatus: string) => {
    try {
      const response = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PUT",
        headers: addCsrfHeader({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ status: newStatus }),
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          toast({ title: "غير مصرح", description: "يرجى تسجيل الدخول كمدير", variant: "destructive" });
          return;
        }
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.message || "Failed to update order");
      }

      // The DB trigger has already persisted an idempotent delivery-care outbox
      // job at this point. Attempt the WhatsApp send immediately from the same
      // admin action, but never turn a messaging outage into an order-status error.
      if (newStatus === "delivered") {
        try {
          const messagingResponse = await fetch(
            `/api/admin/orders/${orderId}/customer-messaging/delivery-care`,
            {
              method: "POST",
              headers: addCsrfHeader({ "Content-Type": "application/json" }),
              credentials: "include",
              body: JSON.stringify({}),
            },
          );
          const messaging = await messagingResponse.json().catch(() => ({})) as {
            status?: string;
            errorCode?: string;
          };

          if (messaging.status === "sent") {
            toast({ title: "واتساب", description: "تم إرسال رسالة ما بعد الاستلام للزبون" });
          } else if (messaging.status === "retry_scheduled") {
            toast({
              title: "واتساب محفوظ للإعادة",
              description: "تعذر الإرسال مؤقتاً؛ الرسالة محفوظة ولن تتكرر وسيعاد إرسالها تلقائياً.",
            });
          } else if (messaging.status === "invalid_phone" || messaging.status === "failed") {
            toast({
              title: "واتساب لم يُرسل",
              description: messaging.errorCode === "INVALID_IRAQI_MOBILE"
                ? "رقم الزبون غير صالح للإرسال عبر واتساب. حالة الطلب بقيت مكتملة."
                : "فشل إرسال رسالة المتابعة. حالة الطلب بقيت مكتملة ويمكن إعادة المحاولة من سجل الرسائل.",
              variant: "destructive",
            });
          }
          // disabled/already_handled/not_due are intentionally silent. Disabled
          // is the safe default until Meta credentials/templates are activated.
        } catch (messagingError) {
          console.error("Post-delivery WhatsApp dispatch failed:", messagingError);
          // Deliberately no destructive order toast: delivery truth succeeded and
          // the durable DB outbox retains the message independently of the browser.
        }
      }

      const statusLabels: Record<string, string> = {
        processing: "⚡ بدأ تجهيز الطلب",
        shipped: "🚚 تم تسليم الطلب لشركة النقل",
        delivered: "✅ تم التوصيل — النقاط أُضيفت للعميل",
        rejected: "❌ رفض الاستلام — بانتظار استلام من الشركة",
        returned: "📦 تم الاسترجاع — المخزون رجع لمكانه",
        cancelled: "🚫 تم إلغاء الطلب",
      };

      toast({ title: "تم التحديث", description: statusLabels[newStatus] || "تم تحديث الحالة" });
      fetchOrders();
    } catch (error: any) {
      console.error("Error updating order:", error);
      toast({ title: "خطأ", description: error.message || "فشل تحديث الحالة", variant: "destructive" });
    }
  };

  const handleArchiveOrder = async () => {
    if (!archiveOrderId) return;
    try {
      const response = await fetch(`/api/admin/orders/${archiveOrderId}`, {
        method: "DELETE",
        headers: addCsrfHeader({}),
        credentials: "include",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "فشل أرشفة الطلب");

      const archivedAt = typeof body.archivedAt === "string"
        ? body.archivedAt
        : new Date().toISOString();
      setOrders((prev) => prev.map((order) =>
        order.id === archiveOrderId ? { ...order, archivedAt } : order,
      ));
      toast({ title: "تمت الأرشفة", description: "انشال الطلب من قائمة التشغيل وبقي سجله محفوظ" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "فشل أرشفة الطلب";
      toast({ title: "تعذر الأرشفة", description: message, variant: "destructive" });
    } finally {
      setArchiveOrderId(null);
    }
  };

  const handleRestoreOrder = async (orderId: string) => {
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/restore`, {
        method: "POST",
        headers: addCsrfHeader({}),
        credentials: "include",
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "فشل استرجاع الطلب");

      setOrders((prev) => prev.map((order) =>
        order.id === orderId ? { ...order, archivedAt: null } : order,
      ));
      toast({ title: "تم الاسترجاع", description: "رجع الطلب إلى قائمة الطلبات الحالية" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "فشل استرجاع الطلب";
      toast({ title: "خطأ", description: message, variant: "destructive" });
    }
  };

  const handlePurgeOrder = async () => {
    if (!purgeOrderId) return;
    const orderId = purgeOrderId;
    setPurgingOrderId(orderId);
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/purge`, {
        method: "POST",
        headers: addCsrfHeader({ "Content-Type": "application/json" }),
        credentials: "include",
        body: JSON.stringify({ reason: "مسح نهائي من جدول إدارة الطلبات" }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.message || "تعذر مسح الطلب نهائياً");

      setOrders((prev) => prev.filter((order) => order.id !== orderId));
      if (selectedOrder?.id === orderId) {
        setSelectedOrder(null);
        setIsDetailOpen(false);
      }
      toast({ title: "تم مسح الطلب نهائياً", description: "اختفى الطلب من النظام وتمت معالجة آثاره القابلة للعكس" });
    } catch (error) {
      const message = error instanceof Error ? error.message : "تعذر مسح الطلب نهائياً";
      toast({ title: "لم يتم المسح", description: message, variant: "destructive" });
    } finally {
      setPurgingOrderId(null);
      setPurgeOrderId(null);
    }
  };

  // Triple confirmation rejection
  const startReject = (orderId: string) => {
    setRejectOrderId(orderId);
    setRejectStep(1);
  };

  const handleRejectConfirm = () => {
    if (rejectStep < 3) {
      setRejectStep(rejectStep + 1);
    } else {
      if (rejectOrderId) handleStatusChange(rejectOrderId, "rejected");
      setRejectOrderId(null);
      setRejectStep(0);
    }
  };

  const handleRejectCancel = () => {
    setRejectOrderId(null);
    setRejectStep(0);
  };

  const filteredOrders = orders.filter((order) => {
    const search = searchTerm.toLowerCase();
    const matchesSearch =
      order.id.toLowerCase().includes(search) ||
      order.customerEmail?.toLowerCase().includes(search) ||
      order.customerName?.toLowerCase().includes(search) ||
      order.orderNumber?.toLowerCase().includes(search);

    let matchesStatus = true;
    if (statusFilter === "active") {
      matchesStatus = !order.archivedAt;
    } else if (statusFilter === "archived") {
      matchesStatus = !!order.archivedAt;
    } else if (statusFilter === "all") {
      matchesStatus = true;
    } else {
      matchesStatus = !order.archivedAt && order.status === statusFilter;
    }

    return matchesSearch && matchesStatus;
  });

  const getStatusInfo = (status: string) => {
    const known = ORDER_STATUSES[status as keyof typeof ORDER_STATUSES];
    if (known) return known;
    return {
      label: `حالة غير معروفة: ${status || "فارغة"}`,
      color: "bg-slate-500 hover:bg-slate-600 text-white",
    };
  };

  const REJECT_MESSAGES = [
    { title: "⚠️ تأكيد رفض الاستلام (1/3)", desc: "هل أنت متأكد من رفض هذا الطلب؟ سيتم إيقاف النقاط المجمدة." },
    { title: "⚠️⚠️ تأكيد ثاني (2/3)", desc: "تأكد مرة ثانية! المخزون سيُرجع عند استلامك من شركة النقل." },
    { title: "🔴 تأكيد نهائي (3/3)", desc: "هذا التأكيد الأخير! بعد الضغط سيتم تسجيل الرفض رسمياً." },
  ];

  return (
    <div className="space-y-4">
      {/* Filters */}
      <div className="flex gap-4 items-center">
        <div className="relative flex-1">
          <Search className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <Input
            type="text"
            placeholder="ابحث عن طلب برقم الطلب أو البريد الإلكتروني..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pr-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="حالة الطلب" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">الطلبات الحالية</SelectItem>
            <SelectItem value="archived">الأرشيف</SelectItem>
            <SelectItem value="all">كل الطلبات</SelectItem>
            {Object.entries(ORDER_STATUSES).map(([key, { label }]) => (
              <SelectItem key={key} value={key}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Orders Table — scrolls horizontally inside its own box on narrow screens */}
      <div className="border rounded-lg overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="text-right">رقم الطلب</TableHead>
              <TableHead className="text-right">العميل</TableHead>
              <TableHead className="text-right">المبلغ</TableHead>
              <TableHead className="text-right">الربح</TableHead>
              <TableHead className="text-right">الحالة</TableHead>
              <TableHead className="text-right">التاريخ</TableHead>
              <TableHead className="text-right">الإجراءات</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">جاري التحميل...</TableCell>
              </TableRow>
            ) : filteredOrders.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50 text-gray-400" />
                  <p className="text-gray-500">لا توجد طلبات</p>
                </TableCell>
              </TableRow>
            ) : (
              filteredOrders.map((order) => {
                const statusInfo = getStatusInfo(order.status);
                const isArchived = !!order.archivedAt;
                return (
                  <TableRow key={order.id} className={isArchived ? "opacity-70 bg-muted/20" : undefined}>
                    <TableCell className="font-mono text-sm font-bold text-primary">
                      {order.orderNumber || order.id.slice(0, 8)}
                    </TableCell>
                    <TableCell>
                      <div>
                        <p className="font-medium">{order.customerName || "غير محدد"}</p>
                        <p className="text-sm text-gray-500">{order.customerEmail || ""}</p>
                      </div>
                    </TableCell>
                    <TableCell className="font-semibold">
                      {getDisplayTotal(order).toLocaleString()} د.ع
                    </TableCell>
                    <TableCell>
                      <OrderListProfitCell profit={order.listProfit} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <Badge className={`${statusInfo.color} border-none`}>{statusInfo.label}</Badge>
                        {isArchived && <Badge variant="outline">مؤرشف</Badge>}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-gray-500">
                      {new Date(order.createdAt).toLocaleDateString('en-GB')}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-2 flex-wrap">
                        <Button size="sm" variant="outline" onClick={() => { setSelectedOrder(order); setIsDetailOpen(true); }}>
                          <Eye className="h-4 w-4" />
                        </Button>

                        {CANCELLABLE_STATUSES.has(order.status) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-red-600 border-red-300 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="إلغاء الطلب"
                            onClick={() => setCancelOrderId(order.id)}
                          >
                            <XCircle className="h-4 w-4 ml-1" />
                            إلغاء الطلب
                          </Button>
                        )}

                        {order.status !== 'delivered' && order.status !== 'cancelled' && !PAYMENT_LOCKED_STATUSES.has(order.status) && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/30"
                            title="مسح الطلب نهائياً"
                            disabled={purgingOrderId === order.id}
                            onClick={() => setPurgeOrderId(order.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}

                        {isArchived ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-primary"
                            title="إرجاع الطلب إلى القائمة"
                            onClick={() => handleRestoreOrder(order.id)}
                          >
                            <RotateCcw className="h-4 w-4 ml-1" />
                            استرجاع
                          </Button>
                        ) : (
                          <>
                            {!PAYMENT_LOCKED_STATUSES.has(order.status) && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-orange-500 border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/30"
                                title="تعديل الفاتورة / راجع"
                                onClick={() => setReturnAdjustOrder(order)}
                              >
                                <ReceiptText className="h-4 w-4" />
                              </Button>
                            )}

                            {ARCHIVABLE_STATUSES.has(order.status) && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground hover:text-foreground"
                                title="أرشفة الطلب"
                                onClick={() => setArchiveOrderId(order.id)}
                              >
                                <Archive className="h-4 w-4" />
                              </Button>
                            )}

                            {order.status === 'pending' && (
                              <Button size="sm" className="bg-yellow-500 hover:bg-yellow-600 text-black" onClick={() => handleStatusChange(order.id, 'processing')}>
                                بدء التجهيز ⚡
                              </Button>
                            )}

                            {order.status === 'pending_payment' && (
                              <span
                                className="text-amber-700 dark:text-amber-300 font-semibold px-3 py-1 border border-amber-300 dark:border-amber-700 rounded-md bg-amber-50 dark:bg-amber-950/30"
                                title="لا يبدأ التجهيز قبل تأكيد الدفع من Wayl"
                              >
                                بانتظار تأكيد الدفع
                              </span>
                            )}

                            {order.status === 'payment_review' && (
                              <span
                                className="text-fuchsia-700 dark:text-fuchsia-300 font-semibold px-3 py-1 border border-fuchsia-300 dark:border-fuchsia-700 rounded-md bg-fuchsia-50 dark:bg-fuchsia-950/30"
                                title="الدفع مؤكد لكن تنفيذ الطلب متوقف حتى مراجعة المخزون"
                              >
                                مراجعة الدفع والمخزون ⚠️
                              </span>
                            )}

                            {order.status === 'processing' && (
                              <OrderShipCarrierDialog orderId={order.id} onShipped={fetchOrders} />
                            )}

                            {order.status === 'shipped' && (
                              <>
                                <Button size="sm" className="bg-green-500 hover:bg-green-600 text-white" onClick={() => setDeliverOrderId(order.id)}>
                                  استلم الزبون ✅
                                </Button>
                                <Button size="sm" variant="destructive" onClick={() => startReject(order.id)}>
                                  رفض الاستلام ❌
                                </Button>
                              </>
                            )}

                            {order.status === 'rejected' && (
                              <Button size="sm" className="bg-purple-500 hover:bg-purple-600 text-white" onClick={() => handleStatusChange(order.id, 'returned')}>
                                استلمت من الشركة 📦
                              </Button>
                            )}

                            {order.status === 'delivered' && (
                              <span className="text-green-600 font-bold px-3 py-1 border border-green-200 rounded-md bg-green-50">مكتمل ✅</span>
                            )}

                            {order.status === 'returned' && (
                              <span className="text-purple-600 font-bold px-3 py-1 border border-purple-200 rounded-md bg-purple-50">تم الاسترجاع 📦</span>
                            )}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>

      {/* Cancel Order Confirmation Dialog */}
      <AlertDialog open={!!cancelOrderId} onOpenChange={(open) => { if (!open) setCancelOrderId(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <XCircle className="h-5 w-5" />
              إلغاء الطلب؟
            </AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              استخدم الإلغاء إذا الزبون تراجع أو رفض الطلب قبل الشحن. إذا الطلب بانتظار الدفع الإلكتروني راح يتحرر حجز المخزون ويتوقف التنفيذ. إذا وصل دفع متأخر بعد الإلغاء، النظام يمنع التجهيز ويحوله تلقائياً إلى مراجعة دفع حتى ما يضيع حق الزبون.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>رجوع</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-600 hover:bg-red-700 text-white"
              onClick={() => {
                const orderId = cancelOrderId;
                setCancelOrderId(null);
                if (orderId) void handleStatusChange(orderId, 'cancelled');
              }}
            >
              تأكيد إلغاء الطلب
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delivery Confirmation Dialog */}
      <AlertDialog open={!!deliverOrderId} onOpenChange={(open) => { if (!open) setDeliverOrderId(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>تأكيد استلام الزبون؟</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              بعد التأكيد راح يتحول الطلب إلى مكتمل، وإذا خدمة واتساب مفعّلة تبدأ رسالة ما بعد الاستلام. تأكد أن الزبون استلم الطلب فعلاً.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              className="bg-green-600 hover:bg-green-700 text-white"
              onClick={() => {
                const orderId = deliverOrderId;
                setDeliverOrderId(null);
                if (orderId) void handleStatusChange(orderId, 'delivered');
              }}
            >
              تأكيد الاستلام
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Triple Confirmation Dialog */}
      <AlertDialog open={rejectStep > 0}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-600">
              <AlertTriangle className="h-5 w-5" />
              {rejectStep > 0 && REJECT_MESSAGES[rejectStep - 1]?.title}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-base">
              {rejectStep > 0 && REJECT_MESSAGES[rejectStep - 1]?.desc}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex gap-2">
            <Button variant="outline" onClick={handleRejectCancel}>إلغاء</Button>
            <Button onClick={handleRejectConfirm} className="bg-red-600 hover:bg-red-700 text-white">
              {rejectStep < 3 ? `تأكيد (${rejectStep}/3)` : "🔴 رفض نهائي!"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Archive Order AlertDialog */}
      <AlertDialog open={!!archiveOrderId} onOpenChange={(open) => { if (!open) setArchiveOrderId(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle>أرشفة الطلب؟</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              راح يختفي الطلب من قائمة التشغيل، بس تبقى الفاتورة والمحاسبة وحركة المخزون وسجل الطلب محفوظة. تكدر ترجعه بأي وقت من الأرشيف.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>إلغاء</AlertDialogCancel>
            <AlertDialogAction onClick={handleArchiveOrder}>
              أرشفة الطلب
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Permanent Purge AlertDialog */}
      <AlertDialog open={!!purgeOrderId} onOpenChange={(open) => { if (!open && !purgingOrderId) setPurgeOrderId(null); }}>
        <AlertDialogContent dir="rtl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-red-600">مسح الطلب نهائياً؟</AlertDialogTitle>
            <AlertDialogDescription className="leading-6">
              هذا مسح نهائي وليس أرشفة. الطلب راح يختفي من النظام وتُرجع آثاره القابلة للعكس من المخزون والكوبون والنقاط. ما تگدر ترجع الطلب بعد المسح. الطلب المستلم أو اللي دخل فعلياً بالمحاسبة محمي والنظام راح يرفض مسحه.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!purgingOrderId}>إلغاء</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => { event.preventDefault(); void handlePurgeOrder(); }}
              disabled={!!purgingOrderId}
              className="bg-red-600 hover:bg-red-700 text-white"
            >
              {purgingOrderId ? "جاري المسح..." : "مسح نهائي"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Return Adjustment Modal */}
      {returnAdjustOrder && (
        <OrderReturnAdjustmentModal
          order={returnAdjustOrder}
          open={!!returnAdjustOrder}
          onClose={() => setReturnAdjustOrder(null)}
        />
      )}

      {/* Order Detail Dialog */}
      <Dialog open={isDetailOpen} onOpenChange={setIsDetailOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" dir="rtl" data-admin-invoice-print>
          {/* Mounted only with this portal: printing another page is unaffected. */}
          <style>{`
            @media print {
              @page aquavoOrderInvoice { size: A4; margin: 12mm; }
              html:has([data-admin-invoice-print]),
              body:has([data-admin-invoice-print]) {
                height: auto !important;
                overflow: visible !important;
                margin: 0 !important;
                background: white !important;
              }
              body:has([data-admin-invoice-print]) > :not([data-admin-invoice-print]):not(:has([data-admin-invoice-print])) {
                display: none !important;
              }
              [data-admin-invoice-print] {
                page: aquavoOrderInvoice;
                position: static !important;
                inset: auto !important;
                transform: none !important;
                translate: none !important;
                display: block !important;
                width: 100% !important;
                max-width: none !important;
                height: auto !important;
                max-height: none !important;
                overflow: visible !important;
                /* Cairo glyphs extend beyond the first and last line boxes. */
                padding: 0.5rem 0 !important;
                margin: 0 !important;
                border: 0 !important;
                border-radius: 0 !important;
                box-shadow: none !important;
                animation: none !important;
              }
              [data-admin-invoice-print], [data-admin-invoice-print] * {
                color: #111 !important;
                background-color: transparent !important;
                box-shadow: none !important;
              }
              [data-admin-invoice-print] button,
              [data-admin-invoice-print] [data-admin-invoice-screen-only] {
                display: none !important;
              }
              [data-admin-invoice-print] [data-admin-invoice-items],
              [data-admin-invoice-print] [data-admin-invoice-items] > div {
                overflow: visible !important;
              }
              [data-admin-invoice-print] table { width: 100% !important; }
              [data-admin-invoice-print] thead { display: table-header-group; }
              [data-admin-invoice-print] tr,
              [data-admin-invoice-print] [data-testid="admin-order-payment-summary"],
              [data-admin-invoice-print] [data-testid="admin-order-invoice-footer"] {
                break-inside: avoid;
              }
            }
          `}</style>
          <DialogHeader className="border-b pb-4">
            <div className="flex justify-between items-start">
              <div>
                <DialogTitle className="text-2xl">فاتورة الطلب</DialogTitle>
                <DialogDescription className="flex items-center gap-2 flex-wrap">
                  <span>رقم الطلب: <span className="text-primary font-mono font-bold" dir="ltr">{selectedOrder?.orderNumber || selectedOrder?.id.slice(0, 8)}</span></span>
                  {selectedOrder?.archivedAt && <Badge variant="outline">مؤرشف</Badge>}
                  {detailReturnCount > 0 && (
                    <span className="text-orange-500 font-semibold text-xs border border-orange-300 rounded px-2 py-0.5 inline-flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 inline" />
                      يوجد {detailReturnCount} تعديل/راجع على هذه الفاتورة
                    </span>
                  )}
                </DialogDescription>
              </div>
              <div className="flex gap-2 print:hidden">
                {selectedOrder && !selectedOrder.archivedAt && !PAYMENT_LOCKED_STATUSES.has(selectedOrder.status) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-orange-500 border-orange-300 hover:bg-orange-50 dark:hover:bg-orange-950/30"
                    onClick={() => { setIsDetailOpen(false); setReturnAdjustOrder(selectedOrder); }}
                  >
                    <ReceiptText className="h-4 w-4 ml-1" />
                    تعديل / راجع
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={() => window.print()}>🖨️ طباعة</Button>
              </div>
            </div>
          </DialogHeader>
          {selectedOrder && (
            <div className="space-y-6 print:text-black">
              <div className="text-center border-b pb-4">
                <h2 className="text-2xl font-bold text-primary">AQUAVO</h2>
                <p className="text-sm text-muted-foreground">متجر أدوات ومستلزمات الأحواض المائية</p>
              </div>
              <div className="grid grid-cols-2 gap-4 p-4 bg-muted/50 rounded-lg">
                <div>
                  <h3 className="font-semibold text-sm text-muted-foreground mb-2">معلومات العميل</h3>
                  <p className="font-medium">{selectedOrder.customerName || "غير محدد"}</p>
                  {selectedOrder.customerPhone && (
                    <p className="text-sm font-mono mt-1">📞 <a href={`tel:${selectedOrder.customerPhone}`} className="text-primary hover:underline" dir="ltr">{selectedOrder.customerPhone}</a></p>
                  )}
                  {(() => {
                    const addrText = parseShippingAddress(selectedOrder.shippingAddress);
                    return addrText ? <p className="text-sm mt-1">📍 {addrText}</p> : null;
                  })()}
                </div>
                <div className="text-left">
                  <h3 className="font-semibold text-sm text-muted-foreground mb-2">تفاصيل الطلب</h3>
                  <p className="text-sm">{new Date(selectedOrder.createdAt).toLocaleDateString('en-GB')}</p>
                  <Badge className={getStatusInfo(selectedOrder.status).color + " mt-2 border-none"}>
                    {getStatusInfo(selectedOrder.status).label}
                  </Badge>
                </div>
              </div>
              <div>
                <h3 className="font-semibold mb-3 flex items-center gap-2">
                  <Package className="h-5 w-5" /> المنتجات
                </h3>
                <div className="border rounded-lg overflow-hidden" data-admin-invoice-items>
                  <Table>
                    <TableHeader className="bg-muted/50">
                      <TableRow>
                        <TableHead className="text-right">المنتج</TableHead>
                        <TableHead className="text-center">الكمية</TableHead>
                        <TableHead className="text-center">السعر</TableHead>
                        <TableHead className="text-left">المجموع</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedOrder.items?.map((item, i) => {
                        const unitPrice = Number(item.priceAtPurchase ?? item.price ?? 0);
                        const productHref = item.productSlug?.trim()
                          ? `/products/${encodeURIComponent(item.productSlug.trim())}`
                          : null;
                        const productDisplay = (
                              <div className="flex items-center gap-2">
                                <img
                                  src={item.image?.trim() || PRODUCT_IMAGE_PLACEHOLDER}
                                  alt={item.image?.trim() ? item.productName : `صورة غير متوفرة: ${item.productName}`}
                                  width={56}
                                  height={56}
                                  className="h-10 w-10 shrink-0 rounded-md border bg-white p-1 object-contain sm:h-14 sm:w-14"
                                  loading="lazy"
                                  decoding="async"
                                  onError={(event) => {
                                    const image = event.currentTarget;
                                    if (image.getAttribute("src") !== PRODUCT_IMAGE_PLACEHOLDER) {
                                      image.src = PRODUCT_IMAGE_PLACEHOLDER;
                                      image.alt = `صورة غير متوفرة: ${item.productName}`;
                                    }
                                  }}
                                />
                                <div className="min-w-0 break-words">
                                  <span>{item.productName}</span>
                                  {item.variantLabel && (
                                    <span className="block text-xs text-muted-foreground">الخيار: {item.variantLabel}</span>
                                  )}
                                </div>
                              </div>
                        );
                        return (
                          <TableRow key={i}>
                            <TableCell className="font-medium">
                              {productHref ? (
                                <a
                                  href={productHref}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`فتح صفحة المنتج: ${item.productName} (تبويب جديد)`}
                                  title="فتح صفحة المنتج في تبويب جديد"
                                  className="block rounded-md transition-colors hover:text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                                >
                                  {productDisplay}
                                </a>
                              ) : productDisplay}
                            </TableCell>
                            <TableCell className="text-center">{item.quantity}</TableCell>
                            <TableCell className="text-center">{unitPrice.toLocaleString()} د.ع</TableCell>
                            <TableCell className="text-left font-semibold">{(unitPrice * item.quantity).toLocaleString()} د.ع</TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              </div>

              {/* === تفاصيل الحركة المالية الكاملة === */}
              <div className="border rounded-lg p-4 space-y-3 bg-muted/30">
                <h3 className="font-bold text-sm flex items-center gap-2 border-b pb-2 mb-2">💰 تفاصيل الحركة المالية</h3>

                <div className="flex justify-between text-sm">
                  <span>مجموع المنتجات:</span>
                  <span className="font-semibold">{(Number(selectedOrder.total ?? 0) - Number(selectedOrder.shippingCost ?? 0) + Number(selectedOrder.discountTotal ?? 0)).toLocaleString()} د.ع</span>
                </div>

                <div className="flex justify-between text-sm">
                  <span>🚚 تكلفة التوصيل:</span>
                  <span className="font-semibold">
                    {Number(selectedOrder.shippingCost ?? 0) > 0
                      ? `${Number(selectedOrder.shippingCost).toLocaleString()} د.ع`
                      : <span className="text-green-500">مجاناً</span>}
                  </span>
                </div>

                {Number(selectedOrder.discountTotal ?? 0) > 0 && (
                  <div className="flex justify-between text-sm text-green-600">
                    <span>🎟️ خصم الكوبون {selectedOrder.couponId ? `(${selectedOrder.couponId})` : ''}:</span>
                    <span className="font-semibold">- {Number(selectedOrder.discountTotal).toLocaleString()} د.ع</span>
                  </div>
                )}

                {Number(selectedOrder.cashbackUsed ?? 0) > 0 && (
                  <div className="flex justify-between text-sm text-blue-600">
                    <span>💳 رصيد باقي مستخدم:</span>
                    <span className="font-semibold">- {Number(selectedOrder.cashbackUsed).toLocaleString()} د.ع</span>
                  </div>
                )}

                {Number(selectedOrder.pointsUsed ?? 0) > 0 && (
                  <div className="flex justify-between text-sm text-purple-600">
                    <span>⭐ نقاط ولاء مستخدمة ({selectedOrder.pointsUsed} نقطة):</span>
                    <span className="font-semibold">- {Number(selectedOrder.pointsDiscount ?? 0).toLocaleString()} د.ع</span>
                  </div>
                )}

                {getDisplayTotal(selectedOrder) !== Number(selectedOrder.total) && (
                  <div className="flex justify-between text-sm text-orange-600">
                    <span>🔄 التقريب لأقرب 250:</span>
                    <span className="font-semibold">
                      {getDisplayTotal(selectedOrder).toLocaleString()} د.ع
                      {getDisplayTotal(selectedOrder) > Number(selectedOrder.total) && (
                        <span className="text-xs mr-1">(+{getDisplayTotal(selectedOrder) - Number(selectedOrder.total)} باقي)</span>
                      )}
                    </span>
                  </div>
                )}

                <div className="border-t pt-3 mt-2" data-testid="admin-order-payment-summary">
                  <div className="flex justify-between items-center">
                    <span className="font-bold text-lg">{t("payment-summary.total")}:</span>
                    <span className="text-2xl font-bold text-primary">
                      {getDisplayTotal(selectedOrder).toLocaleString()} د.ع
                    </span>
                  </div>
                  {selectedPayment && (
                    <dl className="mt-3 space-y-2 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt>{t("payment-summary.methodLabel")}:</dt>
                        <dd className="font-medium">{t(`payment-summary.method.${selectedPayment.method}`)}</dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt>{t("payment-summary.statusLabel")}:</dt>
                        <dd className="font-medium">{t(`payment-summary.state.${selectedPayment.state}`)}</dd>
                      </div>
                    </dl>
                  )}
                </div>

                {Number(selectedOrder.pointsEarned ?? 0) > 0 && (
                  <div className="flex justify-between text-sm bg-green-50 dark:bg-green-950/30 p-2 rounded border border-green-200 dark:border-green-800">
                    <span className="text-green-700 dark:text-green-400">🎁 نقاط ولاء مكتسبة:</span>
                    <span className="font-bold text-green-700 dark:text-green-400">+{selectedOrder.pointsEarned} نقطة</span>
                  </div>
                )}

                {Number(selectedOrder.roundingCashback ?? 0) > 0 && (
                  <div className="flex justify-between text-sm bg-blue-50 dark:bg-blue-950/30 p-2 rounded border border-blue-200 dark:border-blue-800">
                    <span className="text-blue-700 dark:text-blue-400">💰 باقي تقريب (يُضاف للمحفظة):</span>
                    <span className="font-bold text-blue-700 dark:text-blue-400">+{selectedOrder.roundingCashback} د.ع</span>
                  </div>
                )}
              </div>

              {selectedOrder.notes && (
                <div className="p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <p className="text-sm font-semibold text-yellow-800">ملاحظات:</p>
                  <p className="text-sm text-yellow-700">{selectedOrder.notes}</p>
                </div>
              )}

              {/* Return events section */}
              {detailReturnEvents.length > 0 && (
                <div className="border rounded-lg overflow-hidden">
                  <div className="bg-orange-50 dark:bg-orange-950/20 border-b border-orange-200 dark:border-orange-800 px-3 py-2 flex justify-between items-center">
                    <p className="text-xs font-semibold text-orange-700 dark:text-orange-400">
                      تعديلات الفاتورة / الراجعات ({detailReturnEvents.length})
                    </p>
                  </div>
                  <div className="divide-y print:hidden">
                    {detailReturnEvents.map((ev) => {
                      const evTotal = ev.refundAmount + ev.deliveryCostLoss + ev.returnShippingCost +
                        ev.packagingLoss + ev.productWriteOffAmount + ev.cogsLoss;
                      const canVoid = ev.status !== "disputed";
                      return (
                        <div key={ev.id} className="p-3 flex justify-between items-start gap-2 text-sm">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium">{EVENT_TYPE_LABELS[ev.type] ?? ev.type}</span>
                              <span className={`text-xs px-1.5 py-0.5 rounded ${
                                ev.status === "verified"
                                  ? "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400"
                                  : ev.status === "disputed"
                                  ? "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400"
                                  : "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400"
                              }`}>
                                {EVENT_STATUS_LABELS[ev.status] ?? ev.status}
                              </span>
                            </div>
                            {evTotal > 0 && (
                              <p className="text-xs text-red-500">
                                الأثر: -{new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(evTotal)} د.ع
                              </p>
                            )}
                            {ev.note && (
                              <p className="text-xs text-muted-foreground truncate max-w-xs">{ev.note}</p>
                            )}
                            <p className="text-xs text-muted-foreground">
                              {new Date(ev.createdAt).toLocaleDateString("ar-IQ")}
                            </p>
                          </div>
                          {canVoid ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="shrink-0 text-xs h-7 text-red-500 border-red-200 hover:bg-red-50 dark:hover:bg-red-950/30"
                              onClick={() => setVoidDetailConfirm({ id: ev.id, fromStatus: ev.status, note: "" })}
                            >
                              <RotateCcw className="h-3 w-3 ml-1" />
                              مسح التعديل
                            </Button>
                          ) : (
                            <span className="shrink-0 text-xs text-muted-foreground px-2">مستبعد</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div data-admin-invoice-screen-only>
                {PAYMENT_LOCKED_STATUSES.has(selectedOrder.status) ? (
                  <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-200">
                    {selectedOrder.status === "pending_payment"
                      ? "التجهيز متوقف إلى أن تؤكد Wayl نجاح الدفع. بعد التأكيد ينتقل الطلب تلقائياً إلى قيد الانتظار ويظهر زر بدء التجهيز."
                      : "الدفع مؤكد، لكن تنفيذ الطلب متوقف بسبب مراجعة مخزون مطلوبة. لا تبدأ التجهيز قبل حل المراجعة."}
                  </div>
                ) : (
                  <OrderFulfillmentPanel orderId={selectedOrder.id} />
                )}
              </div>

              <div className="text-center text-xs text-muted-foreground border-t pt-4" data-testid="admin-order-invoice-footer">
                <p>شكراً لتسوقكم من AQUAVO</p>
                <p>📞 +964 774 788 0673</p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Void confirmation for order detail */}
      {voidDetailConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[200]">
          <div className="bg-background border rounded-xl p-6 w-96 max-w-[90vw] space-y-4" dir="rtl">
            {voidDetailConfirm.fromStatus === "verified" ? (
              <div className="space-y-2">
                <h3 className="font-bold text-sm text-orange-500">تحذير: تعديل معتمد</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  هذا تعديل معتمد وداخل بالحسابات. سيتم استبعاده من الحسابات بدل حذفه.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <h3 className="font-bold text-sm">مسح التعديل</h3>
                <p className="text-sm text-muted-foreground">
                  سيتم تغيير حالة التعديل إلى "مستبعد" ولن يدخل في الحسابات.
                </p>
              </div>
            )}
            <div>
              <label className="text-xs text-muted-foreground block mb-1">ملاحظة (اختياري)</label>
              <input
                type="text"
                value={voidDetailConfirm.note}
                onChange={(e) => setVoidDetailConfirm((p) => p ? { ...p, note: e.target.value } : null)}
                placeholder="سبب المسح..."
                className="w-full border rounded p-2 bg-background text-sm"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <Button variant="outline" size="sm" onClick={() => setVoidDetailConfirm(null)}>إلغاء</Button>
              <Button
                size="sm"
                variant="destructive"
                disabled={voidDetailMutation.isPending}
                onClick={() => voidDetailMutation.mutate({ id: voidDetailConfirm.id, note: voidDetailConfirm.note || undefined })}
              >
                {voidDetailMutation.isPending ? "جاري..." : "تأكيد المسح"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
