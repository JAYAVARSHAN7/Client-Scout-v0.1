from django.conf import settings
from django.core.validators import MinValueValidator
from django.db import models

class Lead(models.Model):
    class Stage(models.TextChoices):
        RESEARCH = "research", "Research"
        CONTACTED = "contacted", "Contacted"
        REPLIED = "replied", "Replied"
        QUALIFIED = "qualified", "Qualified"
        PROPOSAL = "proposal", "Proposal"
        WON = "won", "Won"
        DECLINED = "declined", "Declined"
        DORMANT = "dormant", "Dormant"

    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="leads")
    name = models.CharField(max_length=160)
    service = models.CharField(max_length=100)
    source_url = models.URLField(blank=True)
    stage = models.CharField(max_length=20, choices=Stage.choices, default=Stage.RESEARCH)
    need = models.TextField(blank=True, max_length=3000)
    notes = models.TextField(blank=True, max_length=5000)
    paid_service_disclosed = models.BooleanField(default=False)
    follow_up = models.DateField(null=True, blank=True)
    quoted_inr = models.DecimalField(max_digits=12, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    received_inr = models.DecimalField(max_digits=12, decimal_places=2, default=0, validators=[MinValueValidator(0)])
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["owner", "stage"]), models.Index(fields=["owner", "follow_up"])]
        constraints = [
            models.CheckConstraint(condition=models.Q(quoted_inr__gte=0), name="quote_nonnegative"),
            models.CheckConstraint(condition=models.Q(received_inr__gte=0), name="received_nonnegative"),
        ]

    def __str__(self):
        return self.name
