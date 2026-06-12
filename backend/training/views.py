import random
import json
from decimal import Decimal, ROUND_HALF_UP
from urllib.request import Request
from urllib.request import urlopen
from django.db import transaction
from django.contrib.auth import login, logout
from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.conf import settings
from django.core.cache import cache
from django.core.mail import send_mail
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt, ensure_csrf_cookie
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
from rest_framework import generics, mixins, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Entitlement, Product, UserProgress
from .serializers import (
    CurrentUserSerializer,
    EntitlementSerializer,
    ExerciseSerializer,
    LoginSerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    ProductSerializer,
    RegisterSerializer,
    UserProfileUpdateSerializer,
    UserProgressSerializer,
)

User = get_user_model()
BASE_COURSE_PRICE_USD = Decimal('49')
EXCHANGE_RATE_CACHE_SECONDS = 60 * 60
FRANKFURTER_RATE_URL = 'https://api.frankfurter.dev/v2/rate'
SUPPORTED_DISPLAY_CURRENCIES = {'ARS', 'CLP', 'COP', 'DOP', 'EUR', 'MXN', 'USD'}
ZERO_DECIMAL_DISPLAY_CURRENCIES = {'ARS', 'CLP', 'COP', 'DOP', 'MXN'}
CURRENCY_SYMBOLS = {
    'ARS': '$',
    'CLP': '$',
    'COP': '$',
    'DOP': 'RD$',
    'EUR': 'EUR ',
    'MXN': '$',
    'USD': 'USD ',
}


def fallback_exchange_payload():
    return {
        'currency': 'USD',
        'converted_amount': 49,
        'base_amount': 49,
        'formatted_display': 'USD 49',
    }


def normalize_currency(value):
    currency = str(value or 'USD').strip().upper()
    if len(currency) != 3 or not currency.isalpha():
        return 'USD'
    return currency


def format_exchange_display(amount, currency):
    if currency == 'USD':
        return 'USD 49'

    if currency in ZERO_DECIMAL_DISPLAY_CURRENCIES:
        quantized = (amount / Decimal('1000')).quantize(Decimal('1'), rounding=ROUND_HALF_UP) * Decimal('1000')
        number = f'{int(quantized):,}'.replace(',', '.')
    else:
        quantized = amount.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)
        number = f'{quantized:,.2f}'

    symbol = CURRENCY_SYMBOLS.get(currency, f'{currency} ')
    return f'{symbol}{number} {currency}'


def get_cached_exchange_rate(currency):
    cache_key = f'mml-exchange-rate-usd-{currency}'
    cached_rate = cache.get(cache_key)
    if cached_rate is not None:
        return Decimal(str(cached_rate))

    url = f'{FRANKFURTER_RATE_URL}/USD/{currency}'
    request = Request(url, headers={'User-Agent': 'MyMusicalLearning/1.0'})
    with urlopen(request, timeout=5) as response:
        body = response.read().decode('utf-8')

    data = json.loads(body)
    rate = data.get('rate')
    if not isinstance(rate, (int, float)):
        raise ValueError('Exchange rate unavailable')

    rate_decimal = Decimal(str(rate))
    if rate_decimal <= 0:
        raise ValueError('Invalid exchange rate')

    cache.set(cache_key, str(rate_decimal), EXCHANGE_RATE_CACHE_SECONDS)
    return rate_decimal


class HasPremiumCourseAccess(BasePermission):
    message = 'Premium access is required for this course.'

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or user.is_superuser:
            return True
        product_slug = getattr(view, 'required_product_slug', None)
        if not product_slug:
            return any(entitlement.is_active for entitlement in user.entitlements.select_related('product').all())

        now = timezone.now()
        return Entitlement.objects.filter(
            user=user,
            status=Entitlement.Status.ACTIVE,
            product__slug=product_slug,
            starts_at__lte=now,
            expires_at__gt=now,
        ).exists()


class ExerciseView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        low_pool = [220, 246, 261]
        high_pool = [660, 698, 784]
        answer = random.choice(['grave', 'agudo'])
        frequency = random.choice(low_pool if answer == 'grave' else high_pool)

        payload = {
            'id': f'ex-{random.randint(1000, 9999)}',
            'day': 1,
            'title': 'Día 1 · Grave o Agudo',
            'instruction': 'Escucha el sonido y elige si es grave o agudo.',
            'type': 'grave_or_agudo',
            'options': ['grave', 'agudo'],
            'audio': {
                'mode': 'generated_tone',
                'frequency': frequency,
                'duration_ms': 900,
                'waveform': 'sine',
            },
            'correct_answer': answer,
        }
        serializer = ExerciseSerializer(payload)
        return Response(serializer.data)


class PublicExchangeRateView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        try:
            currency = normalize_currency(request.query_params.get('currency'))
            if currency == 'USD' or currency not in SUPPORTED_DISPLAY_CURRENCIES:
                return Response(fallback_exchange_payload())

            rate = get_cached_exchange_rate(currency)
            converted_amount = BASE_COURSE_PRICE_USD * rate
            display_amount = (
                int((converted_amount / Decimal('1000')).quantize(Decimal('1'), rounding=ROUND_HALF_UP) * Decimal('1000'))
                if currency in ZERO_DECIMAL_DISPLAY_CURRENCIES
                else float(converted_amount.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP))
            )

            payload = {
                'currency': currency,
                'converted_amount': display_amount,
                'base_amount': 49,
                'formatted_display': format_exchange_display(converted_amount, currency),
            }
            return Response(payload)
        except Exception as exc:
            return Response(fallback_exchange_payload())


@method_decorator(ensure_csrf_cookie, name='dispatch')
class MeView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = CurrentUserSerializer(request.user)
        return Response(serializer.data)

    def patch(self, request):
        serializer = UserProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
            context={'request': request},
        )
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(CurrentUserSerializer(user).data)


@method_decorator(csrf_exempt, name='dispatch')
class RegisterView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        login(request, user)
        return Response(CurrentUserSerializer(user).data, status=status.HTTP_201_CREATED)


@method_decorator(csrf_exempt, name='dispatch')
class LoginView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data['user']
        login(request, user)
        return Response(CurrentUserSerializer(user).data)


@method_decorator(csrf_exempt, name='dispatch')
class PasswordResetRequestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data['email']
        users = User.objects.filter(email__iexact=email, is_active=True)

        for user in users:
            uid = urlsafe_base64_encode(force_bytes(user.pk))
            token = default_token_generator.make_token(user)
            reset_url = f'{settings.FRONTEND_BASE_URL.rstrip("/")}/reset-password?uid={uid}&token={token}'
            subject = 'Restablece tu contraseña de My Musical Learning'
            message = (
                f'Hola {user.first_name or user.username},\n\n'
                'Recibimos una solicitud para restablecer tu contraseña.\n'
                f'Usa este enlace para crear una contraseña nueva:\n{reset_url}\n\n'
                'Si no solicitaste este cambio, puedes ignorar este correo.\n'
                'Por seguridad, el enlace expira automaticamente.'
            )
            send_mail(
                subject,
                message,
                settings.DEFAULT_FROM_EMAIL,
                [user.email],
                fail_silently=False,
            )

        return Response({
            'detail': 'Si el correo existe, enviaremos instrucciones para restablecer la contraseña.',
        })


@method_decorator(csrf_exempt, name='dispatch')
class PasswordResetConfirmView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({'detail': 'Contraseña actualizada correctamente.'})


@method_decorator(csrf_exempt, name='dispatch')
class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        logout(request)
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProductViewSet(viewsets.ReadOnlyModelViewSet):
    serializer_class = ProductSerializer
    permission_classes = [AllowAny]
    lookup_field = 'slug'

    def get_queryset(self):
        return Product.objects.filter(is_active=True).order_by('name')


class EntitlementListView(generics.ListAPIView):
    serializer_class = EntitlementSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return (
            Entitlement.objects
            .filter(user=self.request.user)
            .select_related('product', 'purchase')
            .order_by('-expires_at')
        )


class UserProgressView(mixins.ListModelMixin, mixins.CreateModelMixin, generics.GenericAPIView):
    serializer_class = UserProgressSerializer
    permission_classes = [IsAuthenticated, HasPremiumCourseAccess]
    required_product_slug = 'entrena-tu-oido-90-dias'

    def get_queryset(self):
        return (
            UserProgress.objects
            .filter(user=self.request.user)
            .select_related('product')
            .order_by('product__name', 'day')
        )

    def get(self, request):
        return self.list(request)

    def post(self, request):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        product = serializer.validated_data.get('product')
        if product is None:
            raise ValidationError({'product_slug': ['product_slug is required.']})
        day = serializer.validated_data.get('day') or serializer.validated_data.get('current_day') or 1
        existing = UserProgress.objects.filter(user=request.user, product=product, day=day).first()

        attempts_count = serializer.validated_data.get(
            'attempts_count',
            existing.attempts_count if existing else 0,
        )
        correct_count = serializer.validated_data.get(
            'correct_count',
            existing.correct_count if existing else 0,
        )
        wrong_count = serializer.validated_data.get(
            'wrong_count',
            existing.wrong_count if existing else 0,
        )
        total_exercises = serializer.validated_data.get('total_exercises')
        if correct_count + wrong_count > attempts_count:
            raise ValidationError({
                'attempts_count': ['attempts_count must be greater than or equal to correct_count + wrong_count.'],
            })

        score_denominator = total_exercises if total_exercises is not None else attempts_count
        computed_score = round((correct_count / score_denominator) * 100, 2) if score_denominator > 0 else 0.0
        previous_best = existing.best_score if existing and existing.best_score is not None else None
        best_score = computed_score if previous_best is None else max(previous_best, computed_score)

        now = timezone.now()
        requested_completed = serializer.validated_data.get('completed', False)
        is_reset_request = (
            existing is not None
            and serializer.validated_data.get('completed') is False
            and serializer.validated_data.get('completed_at') is None
            and attempts_count == 0
            and correct_count == 0
            and wrong_count == 0
        )
        completed = False if is_reset_request else ((existing.completed if existing else False) or requested_completed)
        started_at = serializer.validated_data.get('started_at') or (existing.started_at if existing else now)
        if 'completed_at' in serializer.validated_data:
            completed_at = serializer.validated_data.get('completed_at')
        else:
            completed_at = now if completed and (not existing or existing.completed_at is None) else (existing.completed_at if existing else None)

        defaults = {
            'completed': completed,
            'last_score': computed_score,
            'best_score': best_score,
            'attempts_count': attempts_count,
            'correct_count': correct_count,
            'wrong_count': wrong_count,
            'started_at': started_at,
            'completed_at': completed_at,
            'current_day': serializer.validated_data.get('current_day', existing.current_day if existing else day),
            'unlocked_day': serializer.validated_data.get('unlocked_day', existing.unlocked_day if existing else day),
            'completed_days': serializer.validated_data.get('completed_days', existing.completed_days if existing else []),
            'stats': serializer.validated_data.get('stats', existing.stats if existing else {}),
            'last_activity_at': now,
        }
        with transaction.atomic():
            progress, created = UserProgress.objects.update_or_create(
                user=request.user,
                product=product,
                day=day,
                defaults=defaults,
            )
        status_code = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        return Response(self.get_serializer(progress).data, status=status_code)
