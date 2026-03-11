#!/usr/bin/env python3
"""
Debug login issue
"""

import requests
import json

BASE_URL = "https://split-settle-app-1.preview.emergentagent.com/api"
TEST_PHONE = "1234567890"
TEST_PASSWORD = "test123"

def debug_login():
    print("Debugging login issue...")
    
    # Try to register the user first
    print("1. Attempting to register test user...")
    register_data = {
        "phone": TEST_PHONE,
        "password": TEST_PASSWORD,
        "name": "Test User Debug"
    }
    
    response = requests.post(f"{BASE_URL}/auth/register", json=register_data)
    print(f"Register response: {response.status_code}")
    print(f"Register content: {response.text}")
    
    # Now try to login
    print("\n2. Attempting to login with test credentials...")
    login_data = {
        "phone": TEST_PHONE,
        "password": TEST_PASSWORD
    }
    
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    print(f"Login response: {response.status_code}")
    print(f"Login content: {response.text}")
    
    if response.status_code == 400:
        print("\n3. User already exists, this is expected for the test phone")
        print("The login failure might be expected behavior for this test scenario")

if __name__ == "__main__":
    debug_login()