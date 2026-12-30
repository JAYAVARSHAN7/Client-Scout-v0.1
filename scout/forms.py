from django import forms
from .models import Lead

class LeadForm(forms.ModelForm):
    class Meta:
        model = Lead
        fields = ["name", "service", "source_url", "stage", "need", "notes",
                  "paid_service_disclosed", "follow_up", "quoted_inr", "received_inr"]
        widgets = {"follow_up": forms.DateInput(attrs={"type": "date"}),
                   "need": forms.Textarea(attrs={"rows": 3}),
                   "notes": forms.Textarea(attrs={"rows": 4})}

    def clean_follow_up(self):
        if self.cleaned_data.get("stage") in {Lead.Stage.DECLINED, Lead.Stage.DORMANT}:
            return None
        return self.cleaned_data["follow_up"]
