// 1. CONSTANTES DE ESTADO Y ROLES
const ROLES = { ADMIN: 'administrador', OPERATOR: 'operador', CLIENT: 'cliente' };
const STATUS = { PENDING: 'pendiente', CONFIRMED: 'confirmada', CANCELLED: 'cancelada' };

// 2. GESTOR DE ALMACENAMIENTO (Persistencia)
const StorageManager = {
    save: (key, data) => localStorage.setItem(key, JSON.stringify(data)),
    get: (key) => JSON.parse(localStorage.getItem(key)) || [],
    init() {
        if (!localStorage.getItem('users')) {
            const defaultUsers = [
                { id: 1, user: 'admin', pass: '123', role: ROLES.ADMIN },
                { id: 2, user: 'op1', pass: '123', role: ROLES.OPERATOR },
                { id: 3, user: 'user1', pass: '123', role: ROLES.CLIENT }
            ];
            this.save('users', defaultUsers);
        }
    }
};

// 3. MOTOR DEL SISTEMA (ReserveSystem)
const ReserveSystem = {
    currentUser: JSON.parse(sessionStorage.getItem('activeUser')) || null,
    reservations: StorageManager.get('reservations'),
    editingId: null, // Control para reprogramar/editar

    // --- LÓGICA DE ACCESO ---
    login() {
        const u = document.getElementById('login-user').value;
        const p = document.getElementById('login-pass').value;
        const users = StorageManager.get('users');
        const found = users.find(user => user.user === u && user.pass === p);

        if (found) {
            this.currentUser = found;
            sessionStorage.setItem('activeUser', JSON.stringify(found));
            this.render();
        } else {
            alert("Usuario o clave incorrectos");
        }
    },

    logout() {
        sessionStorage.removeItem('activeUser');
        window.location.reload();
    },

    // --- LÓGICA DE NEGOCIO ---
    updateStatus(id, nuevoEstado) {
        const res = this.reservations.find(r => r.id === id);
        if (res) {
            res.status = nuevoEstado;
            StorageManager.save('reservations', this.reservations);
            this.render();
        }
    },

    saveReservation() {
        const date = document.getElementById('res-date').value;
        const time = document.getElementById('res-time').value;
        const desc = document.getElementById('res-desc').value;

        if (!date || !time || !desc) return alert("Por favor, llena todos los campos");

        if (this.editingId) {
            // Reprogramar / Editar existente
            const index = this.reservations.findIndex(r => r.id === this.editingId);
            if (index !== -1) {
                this.reservations[index] = { ...this.reservations[index], date, time, description: desc };
            }
            this.editingId = null;
        } else {
            // Crear nueva (Múltiples permitidas)
            this.reservations.push({
                id: Date.now(),
                userId: this.currentUser.id,
                userName: this.currentUser.user,
                date, time, description: desc,
                status: STATUS.PENDING
            });
        }

        StorageManager.save('reservations', this.reservations);
        this.render();
    },

    prepareEdit(id) {
        this.editingId = id;
        this.render();
        const res = this.reservations.find(r => r.id === id);
        document.getElementById('res-date').value = res.date;
        document.getElementById('res-time').value = res.time;
        document.getElementById('res-desc').value = res.description;
        window.scrollTo(0, 0);
    },

    deleteRes(id) {
        if (confirm("¿Estás seguro de eliminar esta reserva?")) {
            this.reservations = this.reservations.filter(r => r.id !== id);
            StorageManager.save('reservations', this.reservations);
            this.render();
        }
    },

    // --- INTERFAZ DE USUARIO (RENDER) ---
    render() {
        const container = document.getElementById('app-container');
        this.updateNav();

        if (!this.currentUser) {
            container.innerHTML = this.viewLogin();
            return;
        }

        let html = `<h2 class="text-2xl font-bold mb-6 text-slate-700">Panel: ${this.currentUser.role.toUpperCase()}</h2>`;

        // A. ESTADÍSTICAS (Solo Admin)
        if (this.currentUser.role === ROLES.ADMIN) {
            const stats = {
                total: this.reservations.length,
                conf: this.reservations.filter(r => r.status === STATUS.CONFIRMED).length,
                canc: this.reservations.filter(r => r.status === STATUS.CANCELLED).length
            };
            html += `
                <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
                    <div class="bg-blue-500 text-white p-4 rounded shadow">Total: ${stats.total}</div>
                    <div class="bg-green-500 text-white p-4 rounded shadow">Confirmadas: ${stats.conf}</div>
                    <div class="bg-red-500 text-white p-4 rounded shadow">Canceladas: ${stats.canc}</div>
                </div>`;
        }

       // B. FORMULARIO (Visible para Cliente y para el Operador en modo edición)
if (this.currentUser.role === ROLES.CLIENT || (this.currentUser.role === ROLES.OPERATOR && this.editingId)) {
    const isEditing = this.editingId !== null;
    html += `
        <div class="bg-white p-6 rounded shadow mb-8 border-l-4 ${isEditing ? 'border-orange-500' : 'border-blue-500'}">
            <h3 class="font-bold mb-4">${isEditing ? 'Reprogramar / Modificar' : 'Nueva'} Reserva</h3>
            <div class="grid grid-cols-1 md:grid-cols-4 gap-4">
                <input id="res-date" type="date" class="border p-2 rounded">
                <input id="res-time" type="time" class="border p-2 rounded">
                <input id="res-desc" type="text" placeholder="Descripción" class="border p-2 rounded">
                <button onclick="ReserveSystem.saveReservation()" class="bg-blue-600 text-white p-2 rounded font-bold">
                    ${isEditing ? 'GUARDAR CAMBIOS' : 'RESERVAR AHORA'}
                </button>
                ${isEditing ? `<button onclick="ReserveSystem.editingId = null; ReserveSystem.render();" class="text-gray-500 text-xs underline">Cancelar</button>` : ''}
            </div>
        </div>`;
}

        // C. TABLA DE RESERVAS
        html += `
            <div class="bg-white rounded shadow overflow-x-auto border">
                <table class="w-full text-left border-collapse">
                    <thead>
                        <tr class="bg-gray-100 border-b">
                            <th class="p-3">Usuario</th>
                            <th class="p-3">Fecha/Hora</th>
                            <th class="p-3">Descripción</th>
                            <th class="p-3">Estado</th>
                            <th class="p-3">Acciones</th>
                        </tr>
                    </thead>
                    <tbody>`;

        const filtered = this.currentUser.role === ROLES.CLIENT 
            ? this.reservations.filter(r => r.userId === this.currentUser.id)
            : this.reservations;

        filtered.forEach(res => {
            let actions = '';
            
            if (this.currentUser.role === ROLES.ADMIN) {
                actions += `<button onclick="ReserveSystem.updateStatus(${res.id}, '${STATUS.CONFIRMED}')" class="text-green-600 underline mr-2">Confirmar</button>`;
                actions += `<button onclick="ReserveSystem.updateStatus(${res.id}, '${STATUS.CANCELLED}')" class="text-yellow-600 underline mr-2">Cancelar</button>`;
                actions += `<button onclick="ReserveSystem.deleteRes(${res.id})" class="text-red-600 underline">Eliminar</button>`;
            } else if (this.currentUser.role === ROLES.OPERATOR) {
                actions += `<button onclick="ReserveSystem.updateStatus(${res.id}, '${STATUS.CONFIRMED}')" class="text-green-600 underline mr-2">Confirmar</button>`;
                actions += `<button onclick="ReserveSystem.prepareEdit(${res.id})" class="text-blue-600 underline">Reprogramar</button>`;
            } else if (this.currentUser.role === ROLES.CLIENT && res.status === STATUS.PENDING) {
                actions += `<button onclick="ReserveSystem.prepareEdit(${res.id})" class="text-blue-600 underline mr-2">Editar</button>`;
                actions += `<button onclick="ReserveSystem.deleteRes(${res.id})" class="text-red-600 underline">Eliminar</button>`;
            }

            html += `
                <tr class="border-b hover:bg-gray-50">
                    <td class="p-3">${res.userName}</td>
                    <td class="p-3">${res.date} ${res.time}</td>
                    <td class="p-3">${res.description}</td>
                    <td class="p-3"><span class="font-bold uppercase text-xs">${res.status}</span></td>
                    <td class="p-3 text-xs">${actions || 'Sin acciones'}</td>
                </tr>`;
        });

        html += `</tbody></table></div>`;
        container.innerHTML = html;
    },

    viewLogin() {
        return `
            <div class="max-w-md mx-auto bg-white p-8 rounded shadow mt-10 border">
                <h2 class="text-2xl font-bold mb-6 text-center">Ingreso al Sistema</h2>
                <input id="login-user" type="text" placeholder="Usuario" class="w-full p-3 border rounded mb-4">
                <input id="login-pass" type="password" placeholder="Contraseña" class="w-full p-3 border rounded mb-6">
                <button onclick="ReserveSystem.login()" class="w-full bg-blue-600 text-white p-3 rounded font-bold">INGRESAR</button>
            </div>`;
    },

    updateNav() {
        const nav = document.getElementById('nav-actions');
        if (this.currentUser) {
            nav.innerHTML = `<span class="mr-4">Hola, ${this.currentUser.user}</span>
                             <button onclick="ReserveSystem.logout()" class="text-red-500 underline font-bold">Salir</button>`;
        }
    }
};

// 4. INICIALIZACIÓN
document.addEventListener('DOMContentLoaded', () => {
    StorageManager.init();
    ReserveSystem.render();
});