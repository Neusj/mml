from django.db import migrations


def seed_product(apps, schema_editor):
    Product = apps.get_model('training', 'Product')
    Product.objects.update_or_create(
        slug='entrena-tu-oido-90-dias',
        defaults={
            'name': 'Entrena tu oído en 90 días',
            'subtitle': 'Programa interactivo de entrenamiento auditivo',
            'description': (
                'Curso de 90 días con ejercicios diarios, evaluaciones, seguimiento de progreso '
                'y herramientas prácticas para desarrollar el oído musical.'
            ),
            'access_type': 'one_time',
            'price_cents': 4900,
            'currency': 'USD',
            'access_duration_days': 365,
            'is_active': True,
            'metadata': {
                'founding_students': True,
                'total_days': 90,
                'future_membership_credit': True,
            },
        },
    )


def unseed_product(apps, schema_editor):
    Product = apps.get_model('training', 'Product')
    Product.objects.filter(slug='entrena-tu-oido-90-dias').delete()


class Migration(migrations.Migration):
    dependencies = [
        ('training', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(seed_product, unseed_product),
    ]
