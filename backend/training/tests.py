from django.contrib.auth import get_user_model
from django.core import mail
from django.test import TestCase
from django.test import override_settings
from django.utils import timezone

from rest_framework.test import APIClient

from .models import Product, UserProgress


class AuthEmailTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.User = get_user_model()

    def test_register_requires_email_and_uses_it_as_username(self):
        response = self.client.post('/api/auth/register/', {
            'email': 'New.Student@Example.com',
            'password': 'password123',
            'first_name': 'New',
        }, format='json')

        self.assertEqual(response.status_code, 201)
        user = self.User.objects.get(email='new.student@example.com')
        self.assertEqual(user.username, 'new.student@example.com')
        self.assertEqual(response.data['email'], 'new.student@example.com')
        self.assertEqual(response.data['username'], 'new.student@example.com')

    def test_register_rejects_duplicate_email(self):
        self.User.objects.create_user(
            username='existing@example.com',
            email='existing@example.com',
            password='password123',
        )

        response = self.client.post('/api/auth/register/', {
            'email': 'Existing@Example.com',
            'password': 'password456',
        }, format='json')

        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.User.objects.filter(email__iexact='existing@example.com').count(), 1)

    def test_login_accepts_email_and_password(self):
        self.User.objects.create_user(
            username='student@example.com',
            email='student@example.com',
            password='password123',
        )

        response = self.client.post('/api/auth/login/', {
            'email': 'student@example.com',
            'password': 'password123',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['email'], 'student@example.com')

        me_response = self.client.get('/api/me/')
        self.assertEqual(me_response.status_code, 200)
        self.assertEqual(me_response.data['email'], 'student@example.com')

    def test_existing_user_can_login_with_email_and_username_syncs(self):
        user = self.User.objects.create_user(
            username='legacy-student',
            email='legacy@example.com',
            password='password123',
        )

        response = self.client.post('/api/auth/login/', {
            'email': 'legacy@example.com',
            'password': 'password123',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        user.refresh_from_db()
        self.assertEqual(user.username, 'legacy@example.com')
        self.assertEqual(response.data['username'], 'legacy@example.com')


class UserProgressResetTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='student',
            password='password123',
            is_staff=True,
        )
        self.product, _ = Product.objects.get_or_create(
            slug='entrena-tu-oido-90-dias',
            defaults={
                'name': 'Entrena tu oido 90 dias',
                'price_cents': 1000,
                'is_active': True,
            },
        )
        self.client = APIClient()
        self.client.force_authenticate(self.user)

    def test_reset_updates_existing_day_progress_without_losing_best_score(self):
        completed_at = timezone.now()
        progress = UserProgress.objects.create(
            user=self.user,
            product=self.product,
            day=2,
            completed=True,
            last_score=75,
            best_score=90,
            attempts_count=12,
            correct_count=9,
            wrong_count=3,
            completed_at=completed_at,
            current_day=2,
            unlocked_day=3,
            completed_days=[1, 2],
            last_activity_at=completed_at,
        )

        response = self.client.post('/api/progress/', {
            'product_slug': self.product.slug,
            'day': 2,
            'completed': False,
            'completed_at': None,
            'last_score': 0,
            'attempts_count': 0,
            'correct_count': 0,
            'wrong_count': 0,
            'current_day': 2,
            'unlocked_day': 3,
            'completed_days': [1],
            'stats': {},
            'total_exercises': 24,
        }, format='json')

        self.assertEqual(response.status_code, 200)
        progress.refresh_from_db()
        self.assertEqual(response.data['id'], progress.id)
        self.assertEqual(UserProgress.objects.filter(user=self.user, product=self.product, day=2).count(), 1)
        self.assertEqual(progress.attempts_count, 0)
        self.assertEqual(progress.correct_count, 0)
        self.assertEqual(progress.wrong_count, 0)
        self.assertEqual(progress.last_score, 0)
        self.assertEqual(progress.best_score, 90)
        self.assertFalse(progress.completed)
        self.assertIsNone(progress.completed_at)
        self.assertEqual(progress.current_day, 2)
        self.assertEqual(progress.unlocked_day, 3)
        self.assertEqual(progress.completed_days, [1])
        self.assertIsNotNone(progress.last_activity_at)

    def test_progress_score_uses_total_exercises_when_provided(self):
        response = self.client.post('/api/progress/', {
            'product_slug': self.product.slug,
            'day': 3,
            'completed': False,
            'attempts_count': 12,
            'correct_count': 9,
            'wrong_count': 3,
            'current_day': 3,
            'unlocked_day': 3,
            'completed_days': [],
            'stats': {},
            'total_exercises': 24,
        }, format='json')

        self.assertEqual(response.status_code, 201)
        progress = UserProgress.objects.get(user=self.user, product=self.product, day=3)
        self.assertEqual(progress.attempts_count, 12)
        self.assertEqual(progress.correct_count, 9)
        self.assertEqual(progress.wrong_count, 3)
        self.assertEqual(progress.last_score, 37.5)
        self.assertEqual(progress.best_score, 37.5)

    def test_progress_allows_attempts_greater_than_total_exercises(self):
        response = self.client.post('/api/progress/', {
            'product_slug': self.product.slug,
            'day': 4,
            'completed': True,
            'attempts_count': 30,
            'correct_count': 24,
            'wrong_count': 6,
            'current_day': 5,
            'unlocked_day': 5,
            'completed_days': [4],
            'stats': {'completed_exercises': 24},
            'total_exercises': 24,
        }, format='json')

        self.assertEqual(response.status_code, 201)
        progress = UserProgress.objects.get(user=self.user, product=self.product, day=4)
        self.assertEqual(progress.attempts_count, 30)
        self.assertEqual(progress.correct_count, 24)
        self.assertEqual(progress.wrong_count, 6)
        self.assertEqual(progress.last_score, 100)
        self.assertEqual(progress.stats['completed_exercises'], 24)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    FRONTEND_BASE_URL='http://localhost:5173',
)
class PasswordResetTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='reset-user',
            email='student@example.com',
            password='old-password-123',
        )
        self.client = APIClient()

    def test_password_reset_request_sends_generic_email_with_reset_link(self):
        response = self.client.post('/api/auth/password-reset/', {
            'email': 'student@example.com',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertIn('Si el correo existe', response.data['detail'])
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('/reset-password?uid=', mail.outbox[0].body)
        self.assertIn('token=', mail.outbox[0].body)

    def test_password_reset_request_does_not_disclose_unknown_email(self):
        response = self.client.post('/api/auth/password-reset/', {
            'email': 'missing@example.com',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        self.assertIn('Si el correo existe', response.data['detail'])
        self.assertEqual(len(mail.outbox), 0)

    def test_password_reset_confirm_updates_password(self):
        self.client.post('/api/auth/password-reset/', {'email': self.user.email}, format='json')
        body = mail.outbox[0].body
        reset_url = [line for line in body.splitlines() if '/reset-password?' in line][0]
        query = reset_url.split('?', 1)[1]
        params = dict(item.split('=', 1) for item in query.split('&'))

        response = self.client.post('/api/auth/password-reset/confirm/', {
            'uid': params['uid'],
            'token': params['token'],
            'new_password': 'new-password-456',
            'confirm_password': 'new-password-456',
        }, format='json')

        self.assertEqual(response.status_code, 200)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('new-password-456'))

    def test_password_reset_confirm_rejects_mismatched_passwords(self):
        self.client.post('/api/auth/password-reset/', {'email': self.user.email}, format='json')
        body = mail.outbox[0].body
        reset_url = [line for line in body.splitlines() if '/reset-password?' in line][0]
        query = reset_url.split('?', 1)[1]
        params = dict(item.split('=', 1) for item in query.split('&'))

        response = self.client.post('/api/auth/password-reset/confirm/', {
            'uid': params['uid'],
            'token': params['token'],
            'new_password': 'new-password-456',
            'confirm_password': 'different-password-456',
        }, format='json')

        self.assertEqual(response.status_code, 400)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('old-password-123'))
