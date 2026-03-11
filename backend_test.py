#!/usr/bin/env python3
"""
Trip Expense Manager Backend API Test Suite
Tests all API endpoints as specified in the review request
"""

import requests
import json
import sys
from datetime import datetime, timedelta
import uuid

# API Configuration
BASE_URL = "https://split-settle-app-1.preview.emergentagent.com/api"
TEST_PHONE = "1234567890"
TEST_PASSWORD = "test123"
TEST_USER_NAME = "Test User"

class APITester:
    def __init__(self):
        self.auth_token = None
        self.user_id = None
        self.trip_id = None
        self.expense_id = None
        self.family_group_id = None
        self.results = {
            "health": False,
            "auth_register": False,
            "auth_login": False,
            "auth_me": False,
            "trip_create": False,
            "trip_list": False,
            "trip_get": False,
            "trip_update": False,
            "trip_join": False,
            "expense_create": False,
            "expense_list": False,
            "expense_get": False,
            "expense_update": False,
            "settlements": False,
            "analytics": False,
            "family_groups_create": False,
            "family_groups_list": False,
            "export_summary": False,
            "export_whatsapp": False
        }
        
    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")
        
    def make_request(self, method, endpoint, data=None, headers=None, params=None):
        """Make HTTP request with proper error handling"""
        url = f"{BASE_URL}{endpoint}"
        
        try:
            if method.upper() == "GET":
                response = requests.get(url, headers=headers, params=params, timeout=30)
            elif method.upper() == "POST":
                response = requests.post(url, json=data, headers=headers, params=params, timeout=30)
            elif method.upper() == "PUT":
                response = requests.put(url, json=data, headers=headers, timeout=30)
            elif method.upper() == "DELETE":
                response = requests.delete(url, headers=headers, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")
                
            return response
        except requests.exceptions.RequestException as e:
            self.log(f"❌ Request failed for {method} {endpoint}: {str(e)}")
            return None
    
    def get_auth_headers(self):
        """Get authorization headers"""
        if not self.auth_token:
            return {}
        return {"Authorization": f"Bearer {self.auth_token}"}
    
    def test_health_check(self):
        """Test health check endpoint"""
        self.log("Testing Health Check...")
        
        response = self.make_request("GET", "/health")
        if response and response.status_code == 200:
            data = response.json()
            if "status" in data and data["status"] == "healthy":
                self.results["health"] = True
                self.log("✅ Health Check: PASSED")
                return True
        
        self.log("❌ Health Check: FAILED")
        return False
    
    def test_auth_register(self):
        """Test user registration"""
        self.log("Testing User Registration...")
        
        # Generate unique phone for testing
        test_phone = f"123456{datetime.now().strftime('%H%M%S')}"
        
        data = {
            "phone": test_phone,
            "password": TEST_PASSWORD,
            "name": TEST_USER_NAME
        }
        
        response = self.make_request("POST", "/auth/register", data)
        if response and response.status_code == 200:
            result = response.json()
            if "access_token" in result and "user" in result:
                self.auth_token = result["access_token"]
                self.user_id = result["user"]["id"]
                self.results["auth_register"] = True
                self.log("✅ User Registration: PASSED")
                return True
        
        self.log("❌ User Registration: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_auth_login(self):
        """Test user login with known credentials"""
        self.log("Testing User Login...")
        
        # First ensure the test user exists by registering
        register_data = {
            "phone": TEST_PHONE,
            "password": TEST_PASSWORD,
            "name": TEST_USER_NAME + " (Login Test)"
        }
        
        # Try to register (this might fail if user exists, which is fine)
        register_response = self.make_request("POST", "/auth/register", register_data)
        
        # Now test login
        data = {
            "phone": TEST_PHONE,
            "password": TEST_PASSWORD
        }
        
        response = self.make_request("POST", "/auth/login", data)
        if response and response.status_code == 200:
            result = response.json()
            if "access_token" in result and "user" in result:
                # Don't override the token from registration test
                if not self.auth_token:
                    self.auth_token = result["access_token"]
                    self.user_id = result["user"]["id"]
                self.results["auth_login"] = True
                self.log("✅ User Login: PASSED")
                return True
        
        self.log("❌ User Login: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_auth_me(self):
        """Test get current user info"""
        self.log("Testing Get Current User...")
        
        if not self.auth_token:
            self.log("❌ Get Current User: FAILED - No auth token")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", "/auth/me", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and "name" in result and "phone" in result:
                self.results["auth_me"] = True
                self.log("✅ Get Current User: PASSED")
                return True
        
        self.log("❌ Get Current User: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_trip_create(self):
        """Test trip creation"""
        self.log("Testing Trip Creation...")
        
        if not self.auth_token:
            self.log("❌ Trip Creation: FAILED - No auth token")
            return False
        
        data = {
            "name": "Test Trip to Goa",
            "description": "Weekend getaway to beautiful Goa beaches",
            "budget": 50000.0,
            "currency": "₹",
            "start_date": "2024-12-20",
            "end_date": "2024-12-22"
        }
        
        headers = self.get_auth_headers()
        response = self.make_request("POST", "/trips", data, headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and "name" in result and "join_code" in result:
                self.trip_id = result["id"]
                self.join_code = result["join_code"]
                self.results["trip_create"] = True
                self.log("✅ Trip Creation: PASSED")
                return True
        
        self.log("❌ Trip Creation: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_trip_list(self):
        """Test get user trips"""
        self.log("Testing Get User Trips...")
        
        if not self.auth_token:
            self.log("❌ Get User Trips: FAILED - No auth token")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", "/trips", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if isinstance(result, list) and len(result) >= 0:
                self.results["trip_list"] = True
                self.log("✅ Get User Trips: PASSED")
                return True
        
        self.log("❌ Get User Trips: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_trip_get(self):
        """Test get specific trip"""
        self.log("Testing Get Specific Trip...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Get Specific Trip: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/trips/{self.trip_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and result["id"] == self.trip_id:
                self.results["trip_get"] = True
                self.log("✅ Get Specific Trip: PASSED")
                return True
        
        self.log("❌ Get Specific Trip: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_trip_update(self):
        """Test trip update"""
        self.log("Testing Trip Update...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Trip Update: FAILED - No auth token or trip ID")
            return False
        
        data = {
            "description": "Updated: Amazing weekend in Goa with friends"
        }
        
        headers = self.get_auth_headers()
        response = self.make_request("PUT", f"/trips/{self.trip_id}", data, headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "description" in result and "Updated:" in result["description"]:
                self.results["trip_update"] = True
                self.log("✅ Trip Update: PASSED")
                return True
        
        self.log("❌ Trip Update: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_trip_join(self):
        """Test joining trip with join code"""
        self.log("Testing Trip Join...")
        
        if not self.auth_token or not hasattr(self, 'join_code'):
            self.log("❌ Trip Join: FAILED - No auth token or join code")
            return False
        
        headers = self.get_auth_headers()
        params = {"join_code": self.join_code}
        response = self.make_request("POST", "/trips/join", headers=headers, params=params)
        
        if response and response.status_code == 200:
            result = response.json()
            if "message" in result:
                self.results["trip_join"] = True
                self.log("✅ Trip Join: PASSED")
                return True
        
        self.log("❌ Trip Join: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_expense_create(self):
        """Test expense creation"""
        self.log("Testing Expense Creation...")
        
        if not self.auth_token or not self.trip_id or not self.user_id:
            self.log("❌ Expense Creation: FAILED - Missing required data")
            return False
        
        data = {
            "trip_id": self.trip_id,
            "amount": 2500.0,
            "description": "Hotel booking at Goa Beach Resort",
            "category": "Accommodation",
            "date": "2024-12-20",
            "payer_id": self.user_id,
            "split_among": [self.user_id]
        }
        
        headers = self.get_auth_headers()
        response = self.make_request("POST", "/expenses", data, headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and "amount" in result:
                self.expense_id = result["id"]
                self.results["expense_create"] = True
                self.log("✅ Expense Creation: PASSED")
                return True
        
        self.log("❌ Expense Creation: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_expense_list(self):
        """Test get trip expenses"""
        self.log("Testing Get Trip Expenses...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Get Trip Expenses: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/expenses/trip/{self.trip_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if isinstance(result, list) and len(result) >= 0:
                self.results["expense_list"] = True
                self.log("✅ Get Trip Expenses: PASSED")
                return True
        
        self.log("❌ Get Trip Expenses: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_expense_get(self):
        """Test get specific expense"""
        self.log("Testing Get Specific Expense...")
        
        if not self.auth_token or not self.expense_id:
            self.log("❌ Get Specific Expense: FAILED - No auth token or expense ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/expenses/{self.expense_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and result["id"] == self.expense_id:
                self.results["expense_get"] = True
                self.log("✅ Get Specific Expense: PASSED")
                return True
        
        self.log("❌ Get Specific Expense: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_expense_update(self):
        """Test expense update"""
        self.log("Testing Expense Update...")
        
        if not self.auth_token or not self.expense_id:
            self.log("❌ Expense Update: FAILED - No auth token or expense ID")
            return False
        
        data = {
            "amount": 3000.0,
            "description": "Hotel booking at Goa Beach Resort - Premium Room"
        }
        
        headers = self.get_auth_headers()
        response = self.make_request("PUT", f"/expenses/{self.expense_id}", data, headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "amount" in result and result["amount"] == 3000.0:
                self.results["expense_update"] = True
                self.log("✅ Expense Update: PASSED")
                return True
        
        self.log("❌ Expense Update: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_settlements(self):
        """Test settlement calculations"""
        self.log("Testing Settlement Calculations...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Settlement Calculations: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/settlements/{self.trip_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "individual_settlements" in result and "balances" in result:
                self.results["settlements"] = True
                self.log("✅ Settlement Calculations: PASSED")
                
                # Validate settlement algorithm
                balances = result["balances"]
                settlements = result["individual_settlements"]
                
                # Check if balances are calculated correctly
                if balances:
                    total_balance = sum(b["balance"] for b in balances.values())
                    if abs(total_balance) < 0.01:  # Should be close to zero
                        self.log("✅ Settlement Algorithm: Balance validation PASSED")
                    else:
                        self.log(f"⚠️ Settlement Algorithm: Total balance not zero: {total_balance}")
                
                return True
        
        self.log("❌ Settlement Calculations: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_analytics(self):
        """Test trip analytics"""
        self.log("Testing Trip Analytics...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Trip Analytics: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/analytics/{self.trip_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            required_keys = ["category_breakdown", "daily_spending", "individual_spending", "total_spent"]
            if all(key in result for key in required_keys):
                self.results["analytics"] = True
                self.log("✅ Trip Analytics: PASSED")
                return True
        
        self.log("❌ Trip Analytics: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_family_groups_create(self):
        """Test family group creation"""
        self.log("Testing Family Group Creation...")
        
        if not self.auth_token or not self.trip_id or not self.user_id:
            self.log("❌ Family Group Creation: FAILED - Missing required data")
            return False
        
        data = {
            "trip_id": self.trip_id,
            "name": "Test Family",
            "member_ids": [self.user_id]
        }
        
        headers = self.get_auth_headers()
        response = self.make_request("POST", "/family-groups", data, headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "id" in result and "name" in result:
                self.family_group_id = result["id"]
                self.results["family_groups_create"] = True
                self.log("✅ Family Group Creation: PASSED")
                return True
        
        self.log("❌ Family Group Creation: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_family_groups_list(self):
        """Test get family groups for trip"""
        self.log("Testing Get Family Groups...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Get Family Groups: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/family-groups/trip/{self.trip_id}", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if isinstance(result, list) and len(result) >= 0:
                self.results["family_groups_list"] = True
                self.log("✅ Get Family Groups: PASSED")
                return True
        
        self.log("❌ Get Family Groups: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_export_summary(self):
        """Test export summary"""
        self.log("Testing Export Summary...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ Export Summary: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/export/{self.trip_id}/summary", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            required_keys = ["trip", "expenses", "total_spent", "individual_settlements"]
            if all(key in result for key in required_keys):
                self.results["export_summary"] = True
                self.log("✅ Export Summary: PASSED")
                return True
        
        self.log("❌ Export Summary: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def test_export_whatsapp(self):
        """Test WhatsApp export"""
        self.log("Testing WhatsApp Export...")
        
        if not self.auth_token or not self.trip_id:
            self.log("❌ WhatsApp Export: FAILED - No auth token or trip ID")
            return False
        
        headers = self.get_auth_headers()
        response = self.make_request("GET", f"/export/{self.trip_id}/whatsapp", headers=headers)
        
        if response and response.status_code == 200:
            result = response.json()
            if "message" in result and len(result["message"]) > 0:
                self.results["export_whatsapp"] = True
                self.log("✅ WhatsApp Export: PASSED")
                return True
        
        self.log("❌ WhatsApp Export: FAILED")
        if response:
            self.log(f"Response: {response.status_code} - {response.text}")
        return False
    
    def run_all_tests(self):
        """Run all API tests in sequence"""
        self.log("Starting Trip Expense Manager Backend API Tests...")
        self.log("=" * 60)
        
        # Test order matters due to dependencies
        tests = [
            self.test_health_check,
            self.test_auth_register,
            self.test_auth_login,
            self.test_auth_me,
            self.test_trip_create,
            self.test_trip_list,
            self.test_trip_get,
            self.test_trip_update,
            self.test_trip_join,
            self.test_expense_create,
            self.test_expense_list,
            self.test_expense_get,
            self.test_expense_update,
            self.test_settlements,
            self.test_analytics,
            self.test_family_groups_create,
            self.test_family_groups_list,
            self.test_export_summary,
            self.test_export_whatsapp
        ]
        
        for test in tests:
            try:
                test()
            except Exception as e:
                self.log(f"❌ Test {test.__name__} failed with exception: {str(e)}")
        
        self.log("=" * 60)
        self.print_summary()
    
    def print_summary(self):
        """Print test results summary"""
        self.log("TEST RESULTS SUMMARY")
        self.log("=" * 60)
        
        passed = sum(1 for result in self.results.values() if result)
        total = len(self.results)
        
        self.log(f"PASSED: {passed}/{total} tests")
        
        if passed == total:
            self.log("🎉 ALL TESTS PASSED!")
        else:
            self.log("❌ SOME TESTS FAILED:")
            for test_name, result in self.results.items():
                if not result:
                    self.log(f"  - {test_name}")
        
        self.log("=" * 60)

if __name__ == "__main__":
    tester = APITester()
    tester.run_all_tests()