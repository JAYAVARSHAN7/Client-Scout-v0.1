from django.contrib.auth import get_user_model
from django.test import TestCase, Client
from django.urls import reverse
from django.utils import timezone
from .models import Lead

User = get_user_model()

class ScoutTests(TestCase):
    def setUp(self):
        self.alice = User.objects.create_user(username="alice-demo", password="A_Stronger_Demo_Password23!")
        self.bob = User.objects.create_user(username="bob-demo", password="B_Stronger_Demo_Password23!")
        self.a = Lead.objects.create(owner=self.alice,name="Fictional Alpha", service="Portfolio", received_inr=500, follow_up=timezone.localdate())
        self.b = Lead.objects.create(owner=self.bob,name="Fictional Beta", service="Automation", received_inr=9999)
        self.client.force_login(self.alice)
    def payload(self, **extra):
        return {"name":"Synthetic Prospect","service":"Design","stage":"research","quoted_inr":"3000","received_inr":"0", **extra}
    def test_signup_and_logout(self):
        self.client.logout()
        response = self.client.post(reverse("signup"), {"username":"new-synthetic-user","password1":"Str0ng#DemoPassword71","password2":"Str0ng#DemoPassword71"})
        self.assertRedirects(response, reverse("dashboard"))
        self.assertTrue(User.objects.filter(username="new-synthetic-user").exists())
        self.assertContains(self.client.get(reverse("dashboard")), "new-synthetic-user")
        self.assertRedirects(self.client.post(reverse("logout")), reverse("login"))
        self.assertRedirects(self.client.get(reverse("dashboard")), "/login/?next=/")
    def test_signin(self):
        self.client.logout()
        self.assertRedirects(self.client.post(reverse("login"), {"username":"alice-demo","password":"A_Stronger_Demo_Password23!"}), reverse("dashboard"))
    def test_dashboard_isolation_and_total(self):
        response = self.client.get(reverse("dashboard"))
        self.assertContains(response,"Fictional Alpha")
        self.assertNotContains(response,"Fictional Beta")
        self.assertEqual(response.context["stats"]["received"],500)
        self.assertEqual(response.context["stats"]["due"],1)
        self.assertEqual(response.context["stats"]["total"],1)
    def test_cross_user_read_update_delete_denied(self):
        self.assertEqual(self.client.get(reverse("lead_edit", args=[self.b.pk])).status_code,404)
        self.assertEqual(self.client.post(reverse("lead_edit",args=[self.b.pk]),self.payload()).status_code,404)
        self.assertEqual(self.client.post(reverse("lead_delete",args=[self.b.pk])).status_code,404)
        self.b.refresh_from_db()
        self.assertEqual(self.b.name,"Fictional Beta")
    def test_creation_ignores_owner_field(self):
        response = self.client.post(reverse("lead_create"),self.payload(owner=self.bob.pk))
        self.assertRedirects(response,reverse("dashboard"))
        self.assertEqual(Lead.objects.get(name="Synthetic Prospect").owner,self.alice)
    def test_own_edit_and_delete(self):
        self.assertRedirects(self.client.post(reverse("lead_edit",args=[self.a.pk]),self.payload(name="Updated")),reverse("dashboard"))
        self.a.refresh_from_db()
        self.assertEqual(self.a.name,"Updated")
        self.assertEqual(self.client.get(reverse("lead_delete",args=[self.a.pk])).status_code,405)
        self.assertRedirects(self.client.post(reverse("lead_delete",args=[self.a.pk])),reverse("dashboard"))
        self.assertFalse(Lead.objects.filter(pk=self.a.pk).exists())
    def test_decline_clears_followup(self):
        self.client.post(reverse("lead_edit",args=[self.a.pk]),self.payload(stage="declined",follow_up=str(timezone.localdate())))
        self.a.refresh_from_db()
        self.assertIsNone(self.a.follow_up)
        self.assertEqual(self.client.get(reverse("dashboard")).context["stats"]["due"],0)
    def test_search_scope(self):
        self.assertContains(self.client.get(reverse("dashboard"),{"q":"Alpha"}),"Fictional Alpha")
        self.assertNotContains(self.client.get(reverse("dashboard"),{"q":"Beta"}),"Fictional Beta")
    def test_export_scope_and_csv_injection(self):
        Lead.objects.create(owner=self.alice,name="=SUM(1,2)",service="Demo")
        data = self.client.get(reverse("export")).content.decode()
        self.assertIn("Fictional Alpha",data)
        self.assertNotIn("Fictional Beta",data)
        self.assertIn("'=SUM",data)
    def test_negative_money_invalid(self):
        self.assertEqual(self.client.post(reverse("lead_create"),self.payload(received_inr="-100")).status_code,200)
        self.assertFalse(Lead.objects.filter(name="Synthetic Prospect").exists())
    def test_csrf_required(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.alice)
        self.assertEqual(client.post(reverse("lead_create"),self.payload()).status_code,403)
    def test_unauthenticated_export(self):
        self.client.logout()
        self.assertEqual(self.client.get(reverse("export")).status_code,302)
