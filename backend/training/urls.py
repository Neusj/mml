from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    EntitlementListView,
    ExerciseView,
    LoginView,
    LogoutView,
    MeView,
    PasswordResetConfirmView,
    PasswordResetRequestView,
    ProductViewSet,
    PublicExchangeRateView,
    RegisterView,
    UserProgressView,
)

router = DefaultRouter()
router.register('products', ProductViewSet, basename='product')

urlpatterns = [
    path('', include(router.urls)),
    path('exercise/', ExerciseView.as_view(), name='exercise'),
    path('me/', MeView.as_view(), name='me'),
    path('auth/register/', RegisterView.as_view(), name='auth-register'),
    path('auth/login/', LoginView.as_view(), name='auth-login'),
    path('auth/logout/', LogoutView.as_view(), name='auth-logout'),
    path('auth/password-reset/', PasswordResetRequestView.as_view(), name='auth-password-reset'),
    path('auth/password-reset/confirm/', PasswordResetConfirmView.as_view(), name='auth-password-reset-confirm'),
    path('entitlements/', EntitlementListView.as_view(), name='entitlement-list'),
    path('public/exchange-rate/', PublicExchangeRateView.as_view(), name='public-exchange-rate'),
    path('progress/', UserProgressView.as_view(), name='progress'),
]
