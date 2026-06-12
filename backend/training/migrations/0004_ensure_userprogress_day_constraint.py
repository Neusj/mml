from django.db import migrations, models


def assert_no_duplicate_user_progress(apps, schema_editor):
    UserProgress = apps.get_model('training', 'UserProgress')
    duplicates = list(
        UserProgress.objects
        .values('user_id', 'product_id', 'day')
        .order_by()
        .annotate(count=models.Count('id'))
        .filter(count__gt=1)[:10]
    )
    if duplicates:
        formatted = ', '.join(
            f"user_id={item['user_id']} product_id={item['product_id']} day={item['day']} count={item['count']}"
            for item in duplicates
        )
        raise RuntimeError(
            'Duplicate training_userprogress rows exist. Resolve them manually before applying the '
            f'unique constraint. Examples: {formatted}'
        )


def ensure_userprogress_day_constraint(apps, schema_editor):
    if schema_editor.connection.vendor != 'postgresql':
        return

    with schema_editor.connection.cursor() as cursor:
        cursor.execute(
            """
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1
                    FROM pg_constraint
                    WHERE conname = 'unique_user_progress_per_product_day'
                      AND conrelid = 'training_userprogress'::regclass
                ) THEN
                    ALTER TABLE training_userprogress
                    ADD CONSTRAINT unique_user_progress_per_product_day
                    UNIQUE (user_id, product_id, day);
                END IF;
            END $$;
            """
        )


class Migration(migrations.Migration):

    dependencies = [
        ('training', '0003_alter_userprogress_options_and_more'),
    ]

    operations = [
        migrations.RunPython(assert_no_duplicate_user_progress, migrations.RunPython.noop),
        migrations.RunPython(ensure_userprogress_day_constraint, migrations.RunPython.noop),
    ]
