from flask import Flask, jsonify, request
from flask_cors import CORS
import pandas as pd
import os
import logging
from datetime import datetime
from werkzeug.utils import secure_filename

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Configuration
UPLOAD_FOLDER = 'uploads'
ALLOWED_EXTENSIONS = {'xlsx', 'xls', 'csv'}
EXCEL_FILE_PATH = 'data/employees.xlsx'
DEFAULT_SHEET_NAME = 'Sheet1'

# Create upload directory if it doesn't exist
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs('data', exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER

def allowed_file(filename):
    """Check if file extension is allowed"""
    return '.' in filename and \
           filename.rsplit('.', 1)[1].lower() in ALLOWED_EXTENSIONS

class AvailabilityProcessor:
    """Handles processing of employee availability data"""
    
    def __init__(self, file_path=None):
        self.file_path = file_path
        self.data = None

    def load_data_from_file(self, file_obj, sheet_name=DEFAULT_SHEET_NAME):
        """Load data from uploaded file object"""
        try:
            # Determine file type and read accordingly
            filename = file_obj.filename.lower()
            
            if filename.endswith('.csv'):
                self.data = pd.read_csv(file_obj)
            elif filename.endswith(('.xlsx', '.xls')):
                self.data = pd.read_excel(file_obj, sheet_name=sheet_name)
            else:
                raise ValueError("Unsupported file format")
            
            logger.info(f"Successfully loaded {len(self.data)} rows from uploaded file")
            self._validate_data()
            return True
            
        except Exception as e:
            logger.error(f"Error loading uploaded file: {str(e)}")
            raise

    def load_data(self, sheet_name=DEFAULT_SHEET_NAME):
        """Load data from Excel file (existing method)"""
        try:
            if not os.path.exists(self.file_path):
                raise FileNotFoundError(f"Excel file not found at: {self.file_path}")

            self.data = pd.read_excel(self.file_path, sheet_name=sheet_name)
            logger.info(f"Successfully loaded {len(self.data)} rows from Excel file")
            self._validate_data()
            return True

        except Exception as e:
            logger.error(f"Error loading Excel file: {str(e)}")
            raise

    def _validate_data(self):
        """Validate that required columns exist"""
        required_columns = ['Employee Name', 'Availability Percentage']
        missing_columns = [col for col in required_columns if col not in self.data.columns]
        
        if missing_columns:
            available_columns = list(self.data.columns)
            logger.warning(f"Missing columns: {missing_columns}")
            logger.info(f"Available columns: {available_columns}")
            
            column_mapping = {}
            for col in self.data.columns:
                col_lower = col.lower().strip()
                if 'name' in col_lower and 'employee' in col_lower:
                    column_mapping['Employee Name'] = col
                elif 'availability' in col_lower and ('percentage' in col_lower or '%' in col_lower):
                    column_mapping['Availability Percentage'] = col
            
            if column_mapping:
                self.data = self.data.rename(columns=column_mapping)
                logger.info(f"Renamed columns: {column_mapping}")
            else:
                raise ValueError(f"Required columns not found. Available columns: {available_columns}")

    def categorize_availability(self, percentage):
        """Categorize availability percentage into Low/Medium/High"""
        if pd.isna(percentage):
            return "Unknown"
        try:
            if isinstance(percentage, str):
                percentage = float(percentage.replace('%', '').strip())
            percentage = float(percentage)
            
            if 0 <= percentage <= 50:
                return "Low"
            elif 51 <= percentage <= 70:
                return "Medium"
            elif 71 <= percentage <= 100:
                return "High"
            else:
                return "Unknown"
        except (ValueError, TypeError):
            logger.warning(f"Invalid availability value: {percentage}")
            return "Unknown"

    def process_employees(self):
        """Process employee data and return formatted JSON structure"""
        if self.data is None:
            raise ValueError("Data not loaded. Call load_data() first.")

        processed_employees = []
        for index, row in self.data.iterrows():
            try:
                name = str(row['Employee Name']).strip()
                email = str(row.get('E-mail_Address', '')).strip()
                availability = row['Availability Percentage']

                if not name or name.lower() in ['nan', 'none', '']:
                    continue

                if isinstance(availability, str):
                    clean_availability = float(availability.replace('%', '').strip())
                else:
                    clean_availability = float(availability) if pd.notna(availability) else 0

                category = self.categorize_availability(clean_availability)

                employee_data = {
                    "name": name,
                    "availability": round(clean_availability, 1),
                    "category": category,
                    "email": email
                }

                processed_employees.append(employee_data)

            except Exception as e:
                logger.warning(f"Error processing row {index}: {str(e)}")
                continue

        logger.info(f"Successfully processed {len(processed_employees)} employees")
        return processed_employees

    def get_summary_stats(self, employees):
        """Generate summary statistics"""
        if not employees:
            return {}

        categories = {}
        total_employees = len(employees)
        for emp in employees:
            category = emp['category']
            categories[category] = categories.get(category, 0) + 1

        summary = {
            "total_employees": total_employees,
            "categories": {}
        }

        for category, count in categories.items():
            summary["categories"][category] = {
                "count": count,
                "percentage": round((count / total_employees) * 100, 1)
            }

        return summary

# Routes
@app.route('/')
def home():
    """Health check endpoint"""
    return jsonify({
        "status": "success",
        "message": "Employee Availability Dashboard API is running!",
        "timestamp": datetime.now().isoformat(),
        "endpoints": [
            "/api/availability-data",
            "/api/summary-stats",
            "/api/upload-excel",
            "/api/reload-data"
        ]
    })

@app.route('/api/upload-excel', methods=['POST'])
def upload_excel():
    """Handle Excel file upload and process data"""
    try:
        if 'file' not in request.files:
            return jsonify({
                "status": "error",
                "message": "No file provided"
            }), 400

        file = request.files['file']
        
        if file.filename == '':
            return jsonify({
                "status": "error",
                "message": "No file selected"
            }), 400

        if not allowed_file(file.filename):
            return jsonify({
                "status": "error",
                "message": "Invalid file type. Please upload .xlsx, .xls, or .csv files"
            }), 400

        # Process the uploaded file directly without saving
        processor = AvailabilityProcessor()
        processor.load_data_from_file(file)
        employees = processor.process_employees()

        if not employees:
            return jsonify({
                "status": "error",
                "message": "No valid employee data found in uploaded file",
                "data": []
            }), 404

        # Get summary stats
        summary = processor.get_summary_stats(employees)

        return jsonify({
            "status": "success",
            "message": f"File uploaded and processed successfully. Found {len(employees)} employees",
            "timestamp": datetime.now().isoformat(),
            "data": employees,
            "summary": summary
        })

    except Exception as e:
        logger.error(f"Error processing uploaded file: {str(e)}")
        return jsonify({
            "status": "error",
            "message": f"Error processing file: {str(e)}"
        }), 500

@app.route('/api/availability-data', methods=['GET'])
def get_availability_data():
    """Main endpoint to get employee availability data (existing functionality)"""
    try:
        processor = AvailabilityProcessor(EXCEL_FILE_PATH)
        processor.load_data()
        employees = processor.process_employees()

        if not employees:
            return jsonify({
                "status": "error",
                "message": "No valid employee data found",
                "data": []
            }), 404

        return jsonify({
            "status": "success",
            "message": f"Retrieved {len(employees)} employees",
            "timestamp": datetime.now().isoformat(),
            "data": employees
        })

    except FileNotFoundError as e:
        return jsonify({
            "status": "error",
            "message": f"Excel file not found: {str(e)}"
        }), 404
    except Exception as e:
        logger.error(f"Error in get_availability_data: {str(e)}")
        return jsonify({
            "status": "error",
            "message": f"Internal server error: {str(e)}"
        }), 500

@app.route('/api/summary-stats', methods=['GET'])
def get_summary_stats():
    """Get summary statistics about availability categories"""
    try:
        processor = AvailabilityProcessor(EXCEL_FILE_PATH)
        processor.load_data()
        employees = processor.process_employees()
        summary = processor.get_summary_stats(employees)

        return jsonify({
            "status": "success",
            "message": "Summary statistics retrieved successfully",
            "timestamp": datetime.now().isoformat(),
            "data": summary
        })

    except Exception as e:
        logger.error(f"Error in get_summary_stats: {str(e)}")
        return jsonify({
            "status": "error",
            "message": f"Error generating summary: {str(e)}"
        }), 500

@app.route('/api/reload-data', methods=['POST'])
def reload_data():
    """Manually reload data from Excel file"""
    try:
        processor = AvailabilityProcessor(EXCEL_FILE_PATH)
        processor.load_data()
        employees = processor.process_employees()

        return jsonify({
            "status": "success",
            "message": f"Data reloaded successfully. Found {len(employees)} employees",
            "timestamp": datetime.now().isoformat()
        })

    except Exception as e:
        logger.error(f"Error reloading data: {str(e)}")
        return jsonify({
            "status": "error",
            "message": f"Error reloading data: {str(e)}"
        }), 500

@app.errorhandler(404)
def not_found(error):
    return jsonify({
        "status": "error",
        "message": "Endpoint not found"
    }), 404

@app.errorhandler(500)
def internal_error(error):
    return jsonify({
        "status": "error",
        "message": "Internal server error"
    }), 500

if __name__ == '__main__':
    print("🚀 Starting Employee Availability Dashboard API...")
    print("📁 Excel file path:", EXCEL_FILE_PATH)
    print("📁 Upload folder:", UPLOAD_FOLDER)
    
    # Check if Excel file exists
    if os.path.exists(EXCEL_FILE_PATH):
        print("✅ Excel file found!")
        try:
            processor = AvailabilityProcessor(EXCEL_FILE_PATH)
            processor.load_data()
            employees = processor.process_employees()
            print(f"📊 Successfully loaded {len(employees)} employees")
        except Exception as e:
            print(f"⚠️ Warning: Error loading Excel file: {str(e)}")
    else:
        print(f"⚠️ Excel file not found at: {EXCEL_FILE_PATH}")
        print(" Please place your Excel file in the 'data' folder")

    print("\n🌐 API Endpoints:")
    print(" http://localhost:5000/")
    print(" http://localhost:5000/api/availability-data")
    print(" http://localhost:5000/api/summary-stats")
    print(" http://localhost:5000/api/upload-excel")
    
    print("\n🔥 Starting Flask server...")
    app.run(debug=True, host='0.0.0.0', port=5000)
