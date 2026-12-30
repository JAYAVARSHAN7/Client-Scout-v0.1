import csv
from django.contrib.auth import login
from django.contrib.auth.decorators import login_required
from django.contrib.auth.forms import UserCreationForm
from django.db.models import Q, Sum, Count
from django.http import HttpResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.http import require_http_methods, require_POST
from .forms import LeadForm
from .models import Lead

def signup(request):
    if request.user.is_authenticated:
        return redirect("dashboard")
    form = UserCreationForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        user = form.save()
        login(request, user)
        return redirect("dashboard")
    return render(request, "registration/signup.html", {"form": form})

def owned(request):
    return Lead.objects.filter(owner=request.user)

@login_required
def dashboard(request):
    all_leads = owned(request)
    today = timezone.localdate()
    due = all_leads.filter(follow_up__lte=today).exclude(stage__in=[Lead.Stage.DECLINED, Lead.Stage.DORMANT, Lead.Stage.WON])
    q = request.GET.get("q", "").strip()[:200]
    stage = request.GET.get("stage", "")
    leads = all_leads
    if q:
        leads = leads.filter(Q(name__icontains=q)|Q(service__icontains=q)|Q(need__icontains=q))
    if stage in Lead.Stage.values:
        leads = leads.filter(stage=stage)
    totals = all_leads.aggregate(total=Count("id"), received=Sum("received_inr"))
    stats = {"total": totals["total"], "active": all_leads.exclude(stage__in=["declined","dormant","won"]).count(),
             "due": due.count(), "received": totals["received"] or 0}
    return render(request, "scout/dashboard.html", {"leads": leads, "q": q, "stage": stage,
                  "stages": Lead.Stage.choices, "stats": stats, "due": due[:10], "today": today})

@login_required
@require_http_methods(["GET", "POST"])
def lead_create(request):
    form = LeadForm(request.POST or None)
    if request.method == "POST" and form.is_valid():
        lead = form.save(commit=False)
        lead.owner = request.user
        lead.save()
        return redirect("dashboard")
    return render(request, "scout/form.html", {"form": form, "heading": "Add prospect"})

@login_required
@require_http_methods(["GET", "POST"])
def lead_edit(request, pk):
    lead = get_object_or_404(owned(request), pk=pk)
    form = LeadForm(request.POST or None, instance=lead)
    if request.method == "POST" and form.is_valid():
        form.save()
        return redirect("dashboard")
    return render(request, "scout/form.html", {"form": form, "heading": "Edit prospect", "lead": lead})

@login_required
@require_POST
def lead_delete(request, pk):
    get_object_or_404(owned(request), pk=pk).delete()
    return redirect("dashboard")

def spreadsheet_safe(value):
    value = str(value or "")
    return "'" + value if value.lstrip().startswith(("=", "+", "-", "@")) or value.startswith(("\t", "\r", "\n")) else value

@login_required
def export(request):
    response = HttpResponse(content_type="text/csv; charset=utf-8")
    response["Content-Disposition"] = 'attachment; filename="client-scout.csv"'
    writer = csv.writer(response)
    writer.writerow(["Name", "Service", "Stage", "Source URL", "Need", "Notes", "Paid service disclosed", "Follow up", "Quoted INR", "Received INR"])
    for lead in owned(request):
        writer.writerow([spreadsheet_safe(lead.name), spreadsheet_safe(lead.service), lead.get_stage_display(),
            spreadsheet_safe(lead.source_url), spreadsheet_safe(lead.need), spreadsheet_safe(lead.notes),
            lead.paid_service_disclosed, lead.follow_up or "", lead.quoted_inr, lead.received_inr])
    return response
