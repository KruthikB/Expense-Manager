from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.responses import JSONResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
import os
import logging
import json
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
import random
import string
from datetime import datetime, timedelta
from passlib.context import CryptContext
from jose import JWTError, jwt
import bcrypt

# Helper function to serialize MongoDB documents
def serialize_doc(doc):
    """Convert MongoDB document to JSON-serializable dict"""
    if doc is None:
        return None
    if isinstance(doc, list):
        return [serialize_doc(d) for d in doc]
    if isinstance(doc, dict):
        result = {}
        for key, value in doc.items():
            if isinstance(value, ObjectId):
                result[key] = str(value)
            elif isinstance(value, datetime):
                result[key] = value.isoformat()
            elif isinstance(value, dict):
                result[key] = serialize_doc(value)
            elif isinstance(value, list):
                result[key] = [serialize_doc(v) if isinstance(v, (dict, ObjectId)) else v for v in value]
            else:
                result[key] = value
        return result
    if isinstance(doc, ObjectId):
        return str(doc)
    return doc

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'trip_expense_manager')]

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Security
security = HTTPBearer()
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# JWT Settings
SECRET_KEY = os.environ.get("JWT_SECRET", "trip_expense_super_secret_key_2025")
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ==================== MODELS ====================

class UserCreate(BaseModel):
    phone: str
    password: str
    name: str

class UserLogin(BaseModel):
    phone: str
    password: str

class UserResponse(BaseModel):
    id: str
    phone: str
    name: str
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class TripCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    budget: float
    currency: str = "₹"
    start_date: Optional[str] = None
    end_date: Optional[str] = None

class TripUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    budget: Optional[float] = None
    is_locked: Optional[bool] = None

class ParticipantAdd(BaseModel):
    user_id: str
    name: str

class FamilyGroupCreate(BaseModel):
    trip_id: str
    name: str
    member_ids: List[str]

class FamilyGroupUpdate(BaseModel):
    name: Optional[str] = None
    member_ids: Optional[List[str]] = None

class ExpenseCreate(BaseModel):
    trip_id: str
    amount: float
    description: str
    category: str
    date: str
    payer_id: str
    split_among: List[str]  # List of participant IDs who share this expense

class ExpenseUpdate(BaseModel):
    amount: Optional[float] = None
    description: Optional[str] = None
    category: Optional[str] = None
    date: Optional[str] = None
    payer_id: Optional[str] = None
    split_among: Optional[List[str]] = None

# ==================== HELPER FUNCTIONS ====================

def generate_join_code() -> str:
    """Generate a 6-character alphanumeric code"""
    return ''.join(random.choices(string.ascii_uppercase + string.digits, k=6))

def hash_password(password: str) -> str:
    return pwd_context.hash(password)

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
        
        user = await db.users.find_one({"id": user_id})
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
        return user
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")

def calculate_settlements(expenses: List[dict], participants: List[dict]) -> List[dict]:
    """
    Greedy algorithm to minimize total transactions (Net Consolidation)
    Returns list of settlements: {from_id, from_name, to_id, to_name, amount}
    """
    # Calculate net balance for each participant
    balances = {}
    participant_map = {p["id"]: p["name"] for p in participants}
    
    for p in participants:
        balances[p["id"]] = 0.0
    
    for expense in expenses:
        payer_id = expense["payer_id"]
        amount = expense["amount"]
        split_among = expense["split_among"]
        
        if not split_among:
            continue
            
        share = amount / len(split_among)
        
        # Payer paid for everyone
        balances[payer_id] += amount
        
        # Each person in split_among owes their share
        for member_id in split_among:
            balances[member_id] -= share
    
    # Separate into creditors (positive balance) and debtors (negative balance)
    creditors = []
    debtors = []
    
    for user_id, balance in balances.items():
        if balance > 0.01:  # Owed money (paid more than share)
            creditors.append({"id": user_id, "name": participant_map.get(user_id, "Unknown"), "amount": balance})
        elif balance < -0.01:  # Owes money (paid less than share)
            debtors.append({"id": user_id, "name": participant_map.get(user_id, "Unknown"), "amount": -balance})
    
    # Sort by amount (descending) for greedy approach
    creditors.sort(key=lambda x: x["amount"], reverse=True)
    debtors.sort(key=lambda x: x["amount"], reverse=True)
    
    settlements = []
    
    # Greedy settlement
    i, j = 0, 0
    while i < len(creditors) and j < len(debtors):
        creditor = creditors[i]
        debtor = debtors[j]
        
        settle_amount = min(creditor["amount"], debtor["amount"])
        
        if settle_amount > 0.01:
            settlements.append({
                "from_id": debtor["id"],
                "from_name": debtor["name"],
                "to_id": creditor["id"],
                "to_name": creditor["name"],
                "amount": round(settle_amount, 2)
            })
        
        creditor["amount"] -= settle_amount
        debtor["amount"] -= settle_amount
        
        if creditor["amount"] < 0.01:
            i += 1
        if debtor["amount"] < 0.01:
            j += 1
    
    return settlements

def calculate_family_settlements(expenses: List[dict], participants: List[dict], family_groups: List[dict]) -> List[dict]:
    """
    Calculate inter-family debts with proportional splitting
    """
    if not family_groups:
        return []
    
    # Create participant to family mapping
    participant_to_family = {}
    family_names = {}
    
    for fg in family_groups:
        family_names[fg["id"]] = fg["name"]
        for member_id in fg["member_ids"]:
            if member_id not in participant_to_family:
                participant_to_family[member_id] = []
            participant_to_family[member_id].append(fg["id"])
    
    # Calculate family balances
    family_balances = {fg["id"]: 0.0 for fg in family_groups}
    
    for expense in expenses:
        payer_id = expense["payer_id"]
        amount = expense["amount"]
        split_among = expense["split_among"]
        
        if not split_among:
            continue
        
        share_per_person = amount / len(split_among)
        
        # Payer's families get credit
        payer_families = participant_to_family.get(payer_id, [])
        if payer_families:
            credit_per_family = amount / len(payer_families)
            for fam_id in payer_families:
                family_balances[fam_id] += credit_per_family
        
        # Each participant's families get debited
        for member_id in split_among:
            member_families = participant_to_family.get(member_id, [])
            if member_families:
                debit_per_family = share_per_person / len(member_families)
                for fam_id in member_families:
                    family_balances[fam_id] -= debit_per_family
    
    # Calculate family settlements
    creditor_families = []
    debtor_families = []
    
    for fam_id, balance in family_balances.items():
        if balance > 0.01:
            creditor_families.append({"id": fam_id, "name": family_names[fam_id], "amount": balance})
        elif balance < -0.01:
            debtor_families.append({"id": fam_id, "name": family_names[fam_id], "amount": -balance})
    
    creditor_families.sort(key=lambda x: x["amount"], reverse=True)
    debtor_families.sort(key=lambda x: x["amount"], reverse=True)
    
    family_settlements = []
    i, j = 0, 0
    
    while i < len(creditor_families) and j < len(debtor_families):
        creditor = creditor_families[i]
        debtor = debtor_families[j]
        
        settle_amount = min(creditor["amount"], debtor["amount"])
        
        if settle_amount > 0.01:
            family_settlements.append({
                "from_family_id": debtor["id"],
                "from_family_name": debtor["name"],
                "to_family_id": creditor["id"],
                "to_family_name": creditor["name"],
                "amount": round(settle_amount, 2)
            })
        
        creditor["amount"] -= settle_amount
        debtor["amount"] -= settle_amount
        
        if creditor["amount"] < 0.01:
            i += 1
        if debtor["amount"] < 0.01:
            j += 1
    
    return family_settlements

# ==================== AUTH ROUTES ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    # Check if phone already exists
    existing = await db.users.find_one({"phone": user_data.phone})
    if existing:
        raise HTTPException(status_code=400, detail="Phone number already registered")
    
    user_id = str(uuid.uuid4())
    hashed_pw = hash_password(user_data.password)
    
    user = {
        "id": user_id,
        "phone": user_data.phone,
        "password": hashed_pw,
        "name": user_data.name,
        "created_at": datetime.utcnow()
    }
    
    await db.users.insert_one(user)
    
    token = create_access_token({"sub": user_id})
    
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=user_id,
            phone=user_data.phone,
            name=user_data.name,
            created_at=user["created_at"]
        )
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(login_data: UserLogin):
    user = await db.users.find_one({"phone": login_data.phone})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid phone or password")
    
    if not verify_password(login_data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid phone or password")
    
    token = create_access_token({"sub": user["id"]})
    
    return TokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserResponse(
            id=user["id"],
            phone=user["phone"],
            name=user["name"],
            created_at=user["created_at"]
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    return UserResponse(
        id=current_user["id"],
        phone=current_user["phone"],
        name=current_user["name"],
        created_at=current_user["created_at"]
    )

# ==================== TRIP ROUTES ====================

@api_router.post("/trips")
async def create_trip(trip_data: TripCreate, current_user: dict = Depends(get_current_user)):
    trip_id = str(uuid.uuid4())
    join_code = generate_join_code()
    
    # Ensure unique join code
    while await db.trips.find_one({"join_code": join_code}):
        join_code = generate_join_code()
    
    trip = {
        "id": trip_id,
        "name": trip_data.name,
        "description": trip_data.description,
        "budget": trip_data.budget,
        "currency": trip_data.currency,
        "start_date": trip_data.start_date,
        "end_date": trip_data.end_date,
        "owner_id": current_user["id"],
        "join_code": join_code,
        "is_locked": False,
        "participants": [
            {"id": current_user["id"], "name": current_user["name"]}
        ],
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow()
    }
    
    await db.trips.insert_one(trip)
    return serialize_doc(trip)

@api_router.get("/trips")
async def get_user_trips(current_user: dict = Depends(get_current_user)):
    """Get all trips where user is a participant"""
    trips = await db.trips.find({
        "participants.id": current_user["id"]
    }).sort("created_at", -1).to_list(100)
    
    # Add expense stats for each trip
    for trip in trips:
        expenses = await db.expenses.find({"trip_id": trip["id"]}).to_list(1000)
        trip["total_spent"] = sum(e["amount"] for e in expenses)
        trip["expense_count"] = len(expenses)
    
    return serialize_doc(trips)

@api_router.get("/trips/{trip_id}")
async def get_trip(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check if user is a participant
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized to view this trip")
    
    # Add expense stats
    expenses = await db.expenses.find({"trip_id": trip_id}).to_list(1000)
    trip["total_spent"] = sum(e["amount"] for e in expenses)
    trip["expense_count"] = len(expenses)
    
    return serialize_doc(trip)

@api_router.put("/trips/{trip_id}")
async def update_trip(trip_id: str, trip_data: TripUpdate, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    if trip["owner_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Only owner can update trip")
    
    update_data = {k: v for k, v in trip_data.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    await db.trips.update_one({"id": trip_id}, {"$set": update_data})
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return serialize_doc(updated_trip)

@api_router.post("/trips/join")
async def join_trip(join_code: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"join_code": join_code.upper()})
    if not trip:
        raise HTTPException(status_code=404, detail="Invalid join code")
    
    # Check if already a participant
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] in participant_ids:
        return {"message": "Already a participant", "trip": serialize_doc(trip)}
    
    # Add user to participants
    new_participant = {"id": current_user["id"], "name": current_user["name"]}
    await db.trips.update_one(
        {"id": trip["id"]},
        {
            "$push": {"participants": new_participant},
            "$set": {"updated_at": datetime.utcnow()}
        }
    )
    
    updated_trip = await db.trips.find_one({"id": trip["id"]})
    return {"message": "Successfully joined trip", "trip": serialize_doc(updated_trip)}

@api_router.post("/trips/{trip_id}/participants")
async def add_participant(trip_id: str, participant: ParticipantAdd, current_user: dict = Depends(get_current_user)):
    """Add a non-app user as participant (manual add)"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    if trip["is_locked"]:
        raise HTTPException(status_code=400, detail="Trip is locked")
    
    # Check if user is a participant
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Check if participant already exists
    if participant.user_id in participant_ids:
        raise HTTPException(status_code=400, detail="Participant already exists")
    
    new_participant = {"id": participant.user_id, "name": participant.name}
    await db.trips.update_one(
        {"id": trip_id},
        {
            "$push": {"participants": new_participant},
            "$set": {"updated_at": datetime.utcnow()}
        }
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return serialize_doc(updated_trip)

@api_router.delete("/trips/{trip_id}")
async def delete_trip(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    if trip["owner_id"] != current_user["id"]:
        raise HTTPException(status_code=403, detail="Only owner can delete trip")
    
    # Delete trip and related data
    await db.trips.delete_one({"id": trip_id})
    await db.expenses.delete_many({"trip_id": trip_id})
    await db.family_groups.delete_many({"trip_id": trip_id})
    
    return {"message": "Trip deleted successfully"}

# ==================== EXPENSE ROUTES ====================

@api_router.post("/expenses")
async def create_expense(expense_data: ExpenseCreate, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": expense_data.trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    if trip["is_locked"]:
        raise HTTPException(status_code=400, detail="Trip is locked. Cannot add expenses.")
    
    # Check if user is a participant
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expense_id = str(uuid.uuid4())
    expense = {
        "id": expense_id,
        "trip_id": expense_data.trip_id,
        "amount": expense_data.amount,
        "description": expense_data.description,
        "category": expense_data.category,
        "date": expense_data.date,
        "payer_id": expense_data.payer_id,
        "split_among": expense_data.split_among,
        "created_by": current_user["id"],
        "created_at": datetime.utcnow(),
        "updated_at": datetime.utcnow()
    }
    
    await db.expenses.insert_one(expense)
    return serialize_doc(expense)

@api_router.get("/expenses/trip/{trip_id}")
async def get_trip_expenses(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expenses = await db.expenses.find({"trip_id": trip_id}).sort("date", -1).to_list(1000)
    
    # Add payer name to each expense
    participant_map = {p["id"]: p["name"] for p in trip["participants"]}
    for expense in expenses:
        expense["payer_name"] = participant_map.get(expense["payer_id"], "Unknown")
    
    return serialize_doc(expenses)

@api_router.get("/expenses/{expense_id}")
async def get_expense(expense_id: str, current_user: dict = Depends(get_current_user)):
    expense = await db.expenses.find_one({"id": expense_id})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    trip = await db.trips.find_one({"id": expense["trip_id"]})
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    return serialize_doc(expense)

@api_router.put("/expenses/{expense_id}")
async def update_expense(expense_id: str, expense_data: ExpenseUpdate, current_user: dict = Depends(get_current_user)):
    expense = await db.expenses.find_one({"id": expense_id})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    trip = await db.trips.find_one({"id": expense["trip_id"]})
    if trip["is_locked"]:
        raise HTTPException(status_code=400, detail="Trip is locked. Cannot edit expenses.")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in expense_data.dict().items() if v is not None}
    update_data["updated_at"] = datetime.utcnow()
    
    await db.expenses.update_one({"id": expense_id}, {"$set": update_data})
    
    updated_expense = await db.expenses.find_one({"id": expense_id})
    return serialize_doc(updated_expense)

@api_router.delete("/expenses/{expense_id}")
async def delete_expense(expense_id: str, current_user: dict = Depends(get_current_user)):
    expense = await db.expenses.find_one({"id": expense_id})
    if not expense:
        raise HTTPException(status_code=404, detail="Expense not found")
    
    trip = await db.trips.find_one({"id": expense["trip_id"]})
    if trip["is_locked"]:
        raise HTTPException(status_code=400, detail="Trip is locked. Cannot delete expenses.")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.expenses.delete_one({"id": expense_id})
    return {"message": "Expense deleted successfully"}

@api_router.get("/expenses/autocomplete/{trip_id}")
async def get_description_autocomplete(trip_id: str, q: str = "", current_user: dict = Depends(get_current_user)):
    """Get description suggestions from expense history"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    # Get unique descriptions
    pipeline = [
        {"$match": {"trip_id": trip_id}},
        {"$group": {"_id": "$description"}},
        {"$limit": 50}
    ]
    
    if q:
        pipeline[0]["$match"]["description"] = {"$regex": q, "$options": "i"}
    
    results = await db.expenses.aggregate(pipeline).to_list(50)
    return [r["_id"] for r in results if r["_id"]]

# ==================== SETTLEMENT ROUTES ====================

@api_router.get("/settlements/{trip_id}")
async def get_settlements(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expenses = await db.expenses.find({"trip_id": trip_id}).to_list(1000)
    family_groups = await db.family_groups.find({"trip_id": trip_id}).to_list(100)
    
    # Calculate individual settlements
    individual_settlements = calculate_settlements(expenses, trip["participants"])
    
    # Calculate family settlements
    family_settlements = calculate_family_settlements(expenses, trip["participants"], family_groups)
    
    # Calculate individual balances
    balances = {}
    participant_map = {p["id"]: p["name"] for p in trip["participants"]}
    
    for p in trip["participants"]:
        balances[p["id"]] = {"name": p["name"], "paid": 0.0, "owes": 0.0, "balance": 0.0}
    
    for expense in expenses:
        payer_id = expense["payer_id"]
        amount = expense["amount"]
        split_among = expense["split_among"]
        
        if payer_id in balances:
            balances[payer_id]["paid"] += amount
        
        if split_among:
            share = amount / len(split_among)
            for member_id in split_among:
                if member_id in balances:
                    balances[member_id]["owes"] += share
    
    for user_id in balances:
        balances[user_id]["balance"] = round(balances[user_id]["paid"] - balances[user_id]["owes"], 2)
        balances[user_id]["paid"] = round(balances[user_id]["paid"], 2)
        balances[user_id]["owes"] = round(balances[user_id]["owes"], 2)
    
    return {
        "individual_settlements": individual_settlements,
        "family_settlements": family_settlements,
        "balances": balances
    }

# ==================== FAMILY GROUP ROUTES ====================

@api_router.post("/family-groups")
async def create_family_group(group_data: FamilyGroupCreate, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": group_data.trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    group_id = str(uuid.uuid4())
    group = {
        "id": group_id,
        "trip_id": group_data.trip_id,
        "name": group_data.name,
        "member_ids": group_data.member_ids,
        "created_by": current_user["id"],
        "created_at": datetime.utcnow()
    }
    
    await db.family_groups.insert_one(group)
    return serialize_doc(group)

@api_router.get("/family-groups/trip/{trip_id}")
async def get_trip_family_groups(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    groups = await db.family_groups.find({"trip_id": trip_id}).to_list(100)
    
    # Add member names
    participant_map = {p["id"]: p["name"] for p in trip["participants"]}
    for group in groups:
        group["members"] = [
            {"id": mid, "name": participant_map.get(mid, "Unknown")}
            for mid in group["member_ids"]
        ]
    
    return serialize_doc(groups)

@api_router.put("/family-groups/{group_id}")
async def update_family_group(group_id: str, group_data: FamilyGroupUpdate, current_user: dict = Depends(get_current_user)):
    group = await db.family_groups.find_one({"id": group_id})
    if not group:
        raise HTTPException(status_code=404, detail="Family group not found")
    
    trip = await db.trips.find_one({"id": group["trip_id"]})
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    update_data = {k: v for k, v in group_data.dict().items() if v is not None}
    
    await db.family_groups.update_one({"id": group_id}, {"$set": update_data})
    
    updated_group = await db.family_groups.find_one({"id": group_id})
    return serialize_doc(updated_group)

@api_router.delete("/family-groups/{group_id}")
async def delete_family_group(group_id: str, current_user: dict = Depends(get_current_user)):
    group = await db.family_groups.find_one({"id": group_id})
    if not group:
        raise HTTPException(status_code=404, detail="Family group not found")
    
    trip = await db.trips.find_one({"id": group["trip_id"]})
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    await db.family_groups.delete_one({"id": group_id})
    return {"message": "Family group deleted successfully"}

# ==================== ANALYTICS ROUTES ====================

@api_router.get("/analytics/{trip_id}")
async def get_trip_analytics(trip_id: str, current_user: dict = Depends(get_current_user)):
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expenses = await db.expenses.find({"trip_id": trip_id}).to_list(1000)
    participant_map = {p["id"]: p["name"] for p in trip["participants"]}
    
    # Category breakdown
    category_totals = {}
    for expense in expenses:
        cat = expense["category"]
        category_totals[cat] = category_totals.get(cat, 0) + expense["amount"]
    
    category_data = [
        {"category": cat, "amount": round(amt, 2)}
        for cat, amt in category_totals.items()
    ]
    
    # Daily spending
    daily_totals = {}
    for expense in expenses:
        date = expense["date"][:10] if expense["date"] else "Unknown"
        daily_totals[date] = daily_totals.get(date, 0) + expense["amount"]
    
    daily_data = sorted([
        {"date": date, "amount": round(amt, 2)}
        for date, amt in daily_totals.items()
    ], key=lambda x: x["date"])
    
    # Individual spending (who paid)
    individual_totals = {}
    for expense in expenses:
        payer_id = expense["payer_id"]
        payer_name = participant_map.get(payer_id, "Unknown")
        individual_totals[payer_name] = individual_totals.get(payer_name, 0) + expense["amount"]
    
    individual_data = [
        {"name": name, "amount": round(amt, 2)}
        for name, amt in individual_totals.items()
    ]
    
    return {
        "category_breakdown": category_data,
        "daily_spending": daily_data,
        "individual_spending": individual_data,
        "total_spent": round(sum(e["amount"] for e in expenses), 2),
        "budget": trip["budget"],
        "budget_percentage": round((sum(e["amount"] for e in expenses) / trip["budget"]) * 100, 2) if trip["budget"] > 0 else 0
    }

# ==================== EXPORT ROUTES ====================

@api_router.get("/export/{trip_id}/summary")
async def get_export_summary(trip_id: str, current_user: dict = Depends(get_current_user)):
    """Get all data needed for export (PDF/Excel)"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expenses = await db.expenses.find({"trip_id": trip_id}).sort("date", 1).to_list(1000)
    family_groups = await db.family_groups.find({"trip_id": trip_id}).to_list(100)
    
    participant_map = {p["id"]: p["name"] for p in trip["participants"]}
    
    # Format expenses for export
    formatted_expenses = []
    for expense in expenses:
        formatted_expenses.append({
            "date": expense["date"],
            "description": expense["description"],
            "category": expense["category"],
            "amount": expense["amount"],
            "payer": participant_map.get(expense["payer_id"], "Unknown"),
            "split_among": [participant_map.get(pid, "Unknown") for pid in expense["split_among"]]
        })
    
    # Get settlements
    individual_settlements = calculate_settlements(expenses, trip["participants"])
    family_settlements = calculate_family_settlements(expenses, trip["participants"], family_groups)
    
    return {
        "trip": {
            "name": trip["name"],
            "description": trip["description"],
            "budget": trip["budget"],
            "currency": trip["currency"],
            "start_date": trip.get("start_date"),
            "end_date": trip.get("end_date"),
            "participants": [p["name"] for p in trip["participants"]]
        },
        "expenses": formatted_expenses,
        "total_spent": round(sum(e["amount"] for e in expenses), 2),
        "individual_settlements": individual_settlements,
        "family_settlements": family_settlements
    }

@api_router.get("/export/{trip_id}/whatsapp")
async def get_whatsapp_summary(trip_id: str, current_user: dict = Depends(get_current_user)):
    """Generate WhatsApp-friendly text summary"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    participant_ids = [p["id"] for p in trip["participants"]]
    if current_user["id"] not in participant_ids:
        raise HTTPException(status_code=403, detail="Not authorized")
    
    expenses = await db.expenses.find({"trip_id": trip_id}).to_list(1000)
    family_groups = await db.family_groups.find({"trip_id": trip_id}).to_list(100)
    
    total_spent = sum(e["amount"] for e in expenses)
    settlements = calculate_settlements(expenses, trip["participants"])
    family_settlements = calculate_family_settlements(expenses, trip["participants"], family_groups)
    
    # Build WhatsApp message
    currency = trip["currency"]
    lines = [
        f"🧳 *{trip['name']}* - Expense Summary",
        "",
        f"💰 *Total Spent:* {currency}{total_spent:,.2f}",
        f"📊 *Budget:* {currency}{trip['budget']:,.2f}",
        f"👥 *Participants:* {len(trip['participants'])}",
        "",
        "📋 *Settlements:*"
    ]
    
    if settlements:
        for s in settlements:
            lines.append(f"  • {s['from_name']} → {s['to_name']}: {currency}{s['amount']:,.2f}")
    else:
        lines.append("  • All settled! 🎉")
    
    if family_settlements:
        lines.append("")
        lines.append("👨‍👩‍👧‍👦 *Family Settlements:*")
        for fs in family_settlements:
            lines.append(f"  • {fs['from_family_name']} → {fs['to_family_name']}: {currency}{fs['amount']:,.2f}")
    
    lines.append("")
    lines.append("_Generated by Trip Expense Manager_")
    
    return {"message": "\n".join(lines)}

# ==================== HEALTH CHECK ====================

@api_router.get("/")
async def root():
    return {"message": "Trip Expense Manager API", "version": "1.0.0"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
