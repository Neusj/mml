from django.contrib import admin

from .models import Entitlement, PaymentEvent, Product, Purchase, UserProgress


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ('name', 'slug', 'price_cents', 'currency', 'access_duration_days', 'is_active')
    list_filter = ('is_active', 'access_type', 'currency')
    search_fields = ('name', 'slug', 'stripe_price_id')
    prepopulated_fields = {'slug': ('name',)}


@admin.register(Purchase)
class PurchaseAdmin(admin.ModelAdmin):
    list_display = ('user', 'product', 'status', 'amount_cents', 'currency', 'provider', 'purchased_at')
    list_filter = ('status', 'provider', 'currency', 'created_at')
    search_fields = ('user__username', 'user__email', 'product__name', 'provider_checkout_session_id', 'provider_payment_intent_id')
    autocomplete_fields = ('user', 'product')


@admin.register(Entitlement)
class EntitlementAdmin(admin.ModelAdmin):
    list_display = ('user', 'product', 'status', 'starts_at', 'expires_at', 'is_active')
    list_filter = ('status', 'product', 'starts_at', 'expires_at')
    search_fields = ('user__username', 'user__email', 'product__name')
    autocomplete_fields = ('user', 'product', 'purchase')


@admin.register(PaymentEvent)
class PaymentEventAdmin(admin.ModelAdmin):
    list_display = ('provider', 'event_type', 'event_id', 'processed_at', 'created_at')
    list_filter = ('provider', 'event_type', 'processed_at')
    search_fields = ('event_id', 'event_type')


@admin.register(UserProgress)
class UserProgressAdmin(admin.ModelAdmin):
    list_display = ('user', 'product', 'day', 'completed', 'last_score', 'best_score', 'attempts_count', 'correct_count', 'wrong_count', 'completed_at', 'updated_at')
    list_filter = ('product', 'day', 'completed', 'completed_at', 'updated_at')
    search_fields = ('user__username', 'user__email', 'product__name')
    autocomplete_fields = ('user', 'product')

