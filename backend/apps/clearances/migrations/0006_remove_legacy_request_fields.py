# Step 3 of the document-types change: drop the old hard-coded request fields and templates
# (their data was converted into DocumentType / RequestDocument by 0005).

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('clearances', '0005_seed_document_types'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='checklisttemplate',
            name='one_template_per_type_category',
        ),
        migrations.RemoveField(
            model_name='checklisttemplateitem',
            name='template',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='copy_type',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='details',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='documents_legacy',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='first_time_job_seeker',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='purpose',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='purpose_other',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='receiving_school',
        ),
        migrations.RemoveField(
            model_name='clearancerequest',
            name='request_type',
        ),
        migrations.DeleteModel(
            name='ChecklistTemplate',
        ),
        migrations.DeleteModel(
            name='ChecklistTemplateItem',
        ),
    ]
