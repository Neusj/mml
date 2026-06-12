from datetime import timedelta

from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class TimestampedModel(models.Model):
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        abstract = True


class Product(TimestampedModel):
    class AccessType(models.TextChoices):
        ONE_TIME = 'one_time', 'One-time payment'
        SUBSCRIPTION = 'subscription', 'Subscription'

    slug = models.SlugField(unique=True)
    name = models.CharField(max_length=160)
    subtitle = models.CharField(max_length=240, blank=True)
    description = models.TextField(blank=True)
    access_type = models.CharField(max_length=24, choices=AccessType.choices, default=AccessType.ONE_TIME)
    price_cents = models.PositiveIntegerField(validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, default='USD')
    access_duration_days = models.PositiveIntegerField(default=365)
    stripe_price_id = models.CharField(max_length=160, blank=True)
    is_active = models.BooleanField(default=True)
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['name']
        indexes = [
            models.Index(fields=['is_active']),
            models.Index(fields=['stripe_price_id']),
        ]

    def __str__(self):
        return self.name


class Purchase(TimestampedModel):
    class Status(models.TextChoices):
        PENDING = 'pending', 'Pending'
        PAID = 'paid', 'Paid'
        FAILED = 'failed', 'Failed'
        REFUNDED = 'refunded', 'Refunded'
        CANCELED = 'canceled', 'Canceled'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name='purchases')
    product = models.ForeignKey(Product, on_delete=models.PROTECT, related_name='purchases')
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.PENDING)
    amount_cents = models.PositiveIntegerField(validators=[MinValueValidator(0)])
    currency = models.CharField(max_length=3, default='USD')
    provider = models.CharField(max_length=40, default='stripe')
    provider_checkout_session_id = models.CharField(max_length=255, blank=True, db_index=True)
    provider_payment_intent_id = models.CharField(max_length=255, blank=True, db_index=True)
    purchased_at = models.DateTimeField(null=True, blank=True)
    raw_payload = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['provider', 'provider_checkout_session_id'],
                condition=~models.Q(provider_checkout_session_id=''),
                name='unique_purchase_provider_checkout_session',
            ),
            models.UniqueConstraint(
                fields=['provider', 'provider_payment_intent_id'],
                condition=~models.Q(provider_payment_intent_id=''),
                name='unique_purchase_provider_payment_intent',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'product', 'status']),
            models.Index(fields=['provider', 'status']),
        ]

    def __str__(self):
        return f'{self.user} - {self.product} - {self.status}'


class Entitlement(TimestampedModel):
    class Status(models.TextChoices):
        ACTIVE = 'active', 'Active'
        EXPIRED = 'expired', 'Expired'
        REVOKED = 'revoked', 'Revoked'

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='entitlements')
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='entitlements')
    purchase = models.ForeignKey(Purchase, on_delete=models.SET_NULL, null=True, blank=True, related_name='entitlements')
    status = models.CharField(max_length=24, choices=Status.choices, default=Status.ACTIVE)
    starts_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    metadata = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-expires_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'product', 'status'],
                condition=models.Q(status='active'),
                name='unique_active_entitlement_per_product',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'product', 'status']),
            models.Index(fields=['expires_at']),
        ]

    def __str__(self):
        return f'{self.user} - {self.product} - {self.status}'

    @classmethod
    def default_expiry(cls, product):
        return timezone.now() + timedelta(days=product.access_duration_days)

    @property
    def is_active(self):
        return self.status == self.Status.ACTIVE and self.starts_at <= timezone.now() < self.expires_at


class PaymentEvent(TimestampedModel):
    provider = models.CharField(max_length=40, default='stripe')
    event_id = models.CharField(max_length=255, unique=True)
    event_type = models.CharField(max_length=120)
    processed_at = models.DateTimeField(null=True, blank=True)
    payload = models.JSONField(default=dict, blank=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['provider', 'event_type']),
            models.Index(fields=['processed_at']),
        ]

    def __str__(self):
        return f'{self.provider}:{self.event_type}:{self.event_id}'


class UserProgress(TimestampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='course_progress')
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='user_progress')
    day = models.PositiveSmallIntegerField(default=1)
    completed = models.BooleanField(default=False)
    last_score = models.FloatField(null=True, blank=True)
    best_score = models.FloatField(null=True, blank=True)
    attempts_count = models.PositiveIntegerField(default=0)
    correct_count = models.PositiveIntegerField(default=0)
    wrong_count = models.PositiveIntegerField(default=0)
    started_at = models.DateTimeField(null=True, blank=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    current_day = models.PositiveSmallIntegerField(default=1)
    unlocked_day = models.PositiveSmallIntegerField(default=1)
    completed_days = models.JSONField(default=list, blank=True)
    stats = models.JSONField(default=dict, blank=True)
    last_activity_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['product__name', 'day']
        constraints = [
            models.UniqueConstraint(fields=['user', 'product', 'day'], name='unique_user_progress_per_product_day'),
        ]
        indexes = [
            models.Index(fields=['user', 'product', 'completed']),
            models.Index(fields=['user', 'product', 'day']),
            models.Index(fields=['updated_at']),
        ]

    def __str__(self):
        return f'{self.user} - {self.product} - day {self.day}'


class ExerciseAttempt(TimestampedModel):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='exercise_attempts')
    product = models.ForeignKey(Product, on_delete=models.CASCADE, related_name='exercise_attempts')
    progress = models.ForeignKey(
        UserProgress,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='exercise_attempts',
    )
    day = models.PositiveSmallIntegerField()
    exercise_id = models.CharField(max_length=160)
    exercise_type = models.CharField(max_length=80, blank=True)
    prompt = models.TextField(blank=True)
    selected_answer = models.CharField(max_length=160, blank=True)
    correct_answer = models.CharField(max_length=160, blank=True)
    is_correct = models.BooleanField(default=False)
    score = models.FloatField(null=True, blank=True)
    duration_ms = models.PositiveIntegerField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    attempted_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-attempted_at']
        indexes = [
            models.Index(fields=['user', 'product', 'day']),
            models.Index(fields=['exercise_id']),
            models.Index(fields=['attempted_at']),
        ]
        constraints = [
            models.UniqueConstraint(fields=['user', 'product', 'day', 'exercise_id'], name='unique_attempt_per_exercise_day'),
        ]

    def __str__(self):
        return f'{self.user} - {self.exercise_id} - {self.is_correct}'
