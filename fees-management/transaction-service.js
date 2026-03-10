// // ============================================================================
// // TRANSACTION SERVICE - API INTEGRATION
// // ============================================================================

// const TransactionService = {
//     // Get auth token
//     getToken: function() {
//         return localStorage.getItem('admin_jwt_token');
//     },

//     // Get headers with auth
//     getHeaders: function() {
//         return {
//             'Content-Type': 'application/json',
//             'Authorization': `Bearer ${this.getToken()}`
//         };
//     },

//     // Handle API response
//     handleResponse: async function(response) {
//         if (!response.ok) {
//             if (response.status === 401) {
//                 localStorage.removeItem('admin_jwt_token');
//                 localStorage.removeItem('admin_mobile');
//                 window.location.replace('/login.html');
//                 throw new Error('Session expired. Please login again.');
//             }
            
//             let errorMessage;
//             try {
//                 const errorData = await response.json();
//                 errorMessage = errorData.message || errorData.error || `HTTP error! status: ${response.status}`;
//             } catch (e) {
//                 errorMessage = `HTTP error! status: ${response.status}`;
//             }
//             throw new Error(errorMessage);
//         }
        
//         return response.json();
//     },

//     // Create transaction
//     createTransaction: async function(transactionData) {
//         try {
//             const response = await fetch(
//                 `http://localhost:8084/api/transaction/create-transaction`,
//                 {
//                     method: 'POST',
//                     headers: this.getHeaders(),
//                     body: JSON.stringify(transactionData)
//                 }
//             );
//             return await this.handleResponse(response);
//         } catch (error) {
//             console.error('Error creating transaction:', error);
//             throw error;
//         }
//     },

//     // Get transaction by ID
//     getTransactionById: async function(id) {
//         try {
//             const response = await fetch(
//                 `http://localhost:8084/api/transaction/get-transaction-by-Id/${id}`,
//                 { headers: this.getHeaders() }
//             );
//             return await this.handleResponse(response);
//         } catch (error) {
//             console.error('Error fetching transaction:', error);
//             throw error;
//         }
//     },

//     // Get all transactions
//     getAllTransactions: async function() {
//         try {
//             const response = await fetch(
//                 `http://localhost:8084/api/transaction/get-all-transactions`,
//                 { headers: this.getHeaders() }
//             );
//             return await this.handleResponse(response);
//         } catch (error) {
//             console.error('Error fetching transactions:', error);
//             return []; // Return empty array on error
//         }
//     },

//     // Patch transaction
//     patchTransaction: async function(id, transactionData) {
//         try {
//             const response = await fetch(
//                 `http://localhost:8084/api/transaction/patch-transaction/${id}`,
//                 {
//                     method: 'PATCH',
//                     headers: this.getHeaders(),
//                     body: JSON.stringify(transactionData)
//                 }
//             );
//             return await this.handleResponse(response);
//         } catch (error) {
//             console.error('Error patching transaction:', error);
//             throw error;
//         }
//     },

//     // Delete transaction
//     deleteTransaction: async function(id) {
//         try {
//             const response = await fetch(
//                 `http://localhost:8084/api/transaction/delete-transaction/${id}`,
//                 {
//                     method: 'DELETE',
//                     headers: this.getHeaders()
//                 }
//             );
//             return await this.handleResponse(response);
//         } catch (error) {
//             console.error('Error deleting transaction:', error);
//             throw error;
//         }
//     }
// };




// ============================================================
//  transaction-service.js
//  Base URL: http://localhost:8084
//  All transaction-related API calls
// ============================================================

// Note: createTransaction, getTransactionById, getAllTransactions,
//       patchTransaction, deleteTransaction are already in fees-service.js
//       This file re-exports them for clarity and adds UI helpers.

const TX_BASE = 'http://localhost:8084';

function getTxAuthHeaders(contentType = null) {
    const token   = localStorage.getItem('admin_jwt_token');
    const headers = { 'Authorization': `Bearer ${token}` };
    if (contentType) headers['Content-Type'] = contentType;
    return headers;
}

// ─────────────────────────────────────────────────────────────
//  CREATE TRANSACTION (standalone)
// ─────────────────────────────────────────────────────────────
async function txCreate(payload) {
    const res = await fetch(`${TX_BASE}/api/transaction/create-transaction`, {
        method:  'POST',
        headers: getTxAuthHeaders('application/json'),
        body:    JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await res.text());
    return await res.json();
}

// ─────────────────────────────────────────────────────────────
//  GET ALL TRANSACTIONS (standalone)
// ─────────────────────────────────────────────────────────────
async function txGetAll() {
    const res = await fetch(`${TX_BASE}/api/transaction/get-all-transactions`, {
        headers: getTxAuthHeaders()
    });
    if (!res.ok) throw new Error('Failed to fetch transactions');
    return await res.json();
}

// ─────────────────────────────────────────────────────────────
//  PATCH TRANSACTION (standalone)
// ─────────────────────────────────────────────────────────────
async function txPatch(id, updates) {
    const res = await fetch(`${TX_BASE}/api/transaction/patch-transaction/${id}`, {
        method:  'PATCH',
        headers: getTxAuthHeaders('application/json'),
        body:    JSON.stringify(updates)
    });
    if (!res.ok) throw new Error(await res.text());
    return await res.json();
}

// ─────────────────────────────────────────────────────────────
//  DELETE TRANSACTION (standalone)
// ─────────────────────────────────────────────────────────────
async function txDelete(id) {
    const res = await fetch(`${TX_BASE}/api/transaction/delete-transaction/${id}`, {
        method:  'DELETE',
        headers: getTxAuthHeaders()
    });
    if (!res.ok) throw new Error('Delete failed');
}