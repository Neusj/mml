from django.contrib.auth import authenticate, get_user_model, password_validation
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from .models import Entitlement, Product, UserProgress

User = get_user_model()


class ExerciseSerializer(serializers.Serializer):
    id = serializers.CharField()
    day = serializers.IntegerField()
    title = serializers.CharField()
    instruction = serializers.CharField()
    type = serializers.CharField()
    options = serializers.ListField(child=serializers.CharField())
    audio = serializers.DictField()
    correct_answer = serializers.CharField()


class CurrentUserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    email = serializers.EmailField(allow_blank=True)
    first_name = serializers.CharField(allow_blank=True)
    last_name = serializers.CharField(allow_blank=True)
    is_staff = serializers.BooleanField()
    is_superuser = serializers.BooleanField()
    has_premium_access = serializers.SerializerMethodField()

    def get_has_premium_access(self, obj):
        if obj.is_staff or obj.is_superuser:
            return True
        return any(entitlement.is_active for entitlement in obj.entitlements.select_related('product').all())


class UserProfileUpdateSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False, allow_blank=True)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)

    def validate_email(self, value):
        user = self.context['request'].user
        if value and User.objects.filter(email__iexact=value).exclude(pk=user.pk).exists():
            raise serializers.ValidationError('This email is already registered.')
        return value

    def update(self, instance, validated_data):
        for field in ('email', 'first_name', 'last_name'):
            if field in validated_data:
                setattr(instance, field, validated_data[field])
        instance.save(update_fields=['email', 'first_name', 'last_name'])
        return instance


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150, required=False, allow_blank=True)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8)
    first_name = serializers.CharField(required=False, allow_blank=True, max_length=150)
    last_name = serializers.CharField(required=False, allow_blank=True, max_length=150)

    def validate_username(self, value):
        if value and User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError('This username is already registered.')
        return value

    def validate_email(self, value):
        email = value.strip().lower()
        if User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError('This email is already registered.')
        return email

    def create(self, validated_data):
        password = validated_data.pop('password')
        email = validated_data['email']
        validated_data['username'] = email
        user = User(**validated_data)
        user.set_password(password)
        user.save()
        return user


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField(required=False)
    username = serializers.CharField(required=False)
    password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        identifier = (attrs.get('email') or attrs.get('username') or '').strip()
        if not identifier:
            raise serializers.ValidationError('Email and password are required.')

        user = (
            User.objects
            .filter(email__iexact=identifier, is_active=True)
            .order_by('pk')
            .first()
        )
        if user is None:
            user = (
                User.objects
                .filter(username__iexact=identifier, is_active=True)
                .order_by('pk')
                .first()
            )

        if user is None:
            raise serializers.ValidationError('Invalid email or password.')

        user = authenticate(
            request=self.context.get('request'),
            username=user.get_username(),
            password=attrs.get('password'),
        )
        if not user:
            raise serializers.ValidationError('Invalid email or password.')

        if user.email and user.username.lower() != user.email.lower():
            email_username_exists = (
                User.objects
                .filter(username__iexact=user.email)
                .exclude(pk=user.pk)
                .exists()
            )
            if not email_username_exists:
                user.username = user.email.strip().lower()
                user.save(update_fields=['username'])

        attrs['user'] = user
        return attrs


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField()

    def validate_email(self, value):
        return value.strip().lower()


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField()
    token = serializers.CharField()
    new_password = serializers.CharField(write_only=True, min_length=8, trim_whitespace=False)
    confirm_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        if attrs['new_password'] != attrs['confirm_password']:
            raise serializers.ValidationError({'confirm_password': 'Las contraseñas no coinciden.'})

        try:
            uid = force_str(urlsafe_base64_decode(attrs['uid']))
            user = User.objects.get(pk=uid, is_active=True)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            raise serializers.ValidationError({'token': 'El enlace no es válido o ya expiró.'})

        if not default_token_generator.check_token(user, attrs['token']):
            raise serializers.ValidationError({'token': 'El enlace no es válido o ya expiró.'})

        password_validation.validate_password(attrs['new_password'], user)
        attrs['user'] = user
        return attrs

    def save(self):
        user = self.validated_data['user']
        user.set_password(self.validated_data['new_password'])
        user.save(update_fields=['password'])
        return user


class ProductSerializer(serializers.ModelSerializer):
    price = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = (
            'id',
            'slug',
            'name',
            'subtitle',
            'description',
            'access_type',
            'price_cents',
            'price',
            'currency',
            'access_duration_days',
            'is_active',
            'metadata',
        )
        read_only_fields = fields

    def get_price(self, obj):
        return obj.price_cents / 100


class EntitlementSerializer(serializers.ModelSerializer):
    product = ProductSerializer(read_only=True)
    is_active = serializers.BooleanField(read_only=True)

    class Meta:
        model = Entitlement
        fields = (
            'id',
            'product',
            'status',
            'starts_at',
            'expires_at',
            'is_active',
            'metadata',
            'created_at',
            'updated_at',
        )
        read_only_fields = fields


class UserProgressSerializer(serializers.ModelSerializer):
    product_slug = serializers.SlugRelatedField(
        source='product',
        slug_field='slug',
        queryset=Product.objects.filter(is_active=True),
        write_only=True,
        required=True,
        error_messages={
            'required': 'product_slug is required.',
            'null': 'product_slug is required.',
            'blank': 'product_slug is required.',
        },
    )
    product = ProductSerializer(read_only=True)
    total_exercises = serializers.IntegerField(write_only=True, required=False, min_value=1)

    class Meta:
        model = UserProgress
        fields = (
            'id',
            'product',
            'product_slug',
            'day',
            'completed',
            'last_score',
            'best_score',
            'attempts_count',
            'correct_count',
            'wrong_count',
            'started_at',
            'completed_at',
            'current_day',
            'unlocked_day',
            'completed_days',
            'stats',
            'total_exercises',
            'last_activity_at',
            'created_at',
            'updated_at',
        )
        read_only_fields = ('id', 'product', 'created_at', 'updated_at')

    def validate_day(self, value):
        if value < 1:
            raise serializers.ValidationError('day must be greater than or equal to 1.')
        return value

    def validate_completed_days(self, value):
        if not isinstance(value, list) or not all(isinstance(day, int) for day in value):
            raise serializers.ValidationError('completed_days must be a list of integers.')
        return sorted(set(value))
