import React, { useCallback, useEffect, useState } from 'react';
import WorkspaceTable from '../../shared/WorkspaceTable';
import { schoolRequest, schoolCurrencies, currencyDigits, formatMinorMoney } from '../../shared/schoolApi';

const emptyVehicle = { registration: '', capacity: 1, driverName: '', driverPhone: '', routeName: '', currency: 'INR', status: 'active', stops: [] };
const emptyAllocation = { studentEmail: '', pickupStopId: '', dropStopId: '', monthlyFee: '0' };

export default function TransportWorkspace({ role, students = [], initialStudentId = '' }) {
  const admin = role === 'admin';
  const [studentId, setStudentId] = useState(initialStudentId);
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [vehicles, setVehicles] = useState(null);
  const [roster, setRoster] = useState(null);
  const [form, setForm] = useState({ ...emptyVehicle });
  const [editing, setEditing] = useState(null);
  const [allocating, setAllocating] = useState(null);
  const [editingAllocation, setEditingAllocation] = useState('');
  const [allocationForm, setAllocationForm] = useState({ ...emptyAllocation });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const load = useCallback(async (vehiclePage = 1, rosterPage = 1) => {
    const query = new URLSearchParams({ page: rosterPage, ...(vehicleFilter ? { vehicleId: vehicleFilter } : {}), ...(role === 'parent' ? { studentId } : {}) });
    const [nextVehicles, nextRoster] = await Promise.all([
      admin ? schoolRequest(`/api/transport/vehicles?page=${vehiclePage}`) : null,
      role === 'parent' && !studentId ? null : schoolRequest(`/api/transport/allocations?${query}`)
    ]);
    setVehicles(nextVehicles); setRoster(nextRoster);
  }, [admin, role, studentId, vehicleFilter]);
  useEffect(() => {
    setVehicles(null); setRoster(null); setBusy(true); setError(''); setMessage('');
    load().catch(error => setError(error.message)).finally(() => setBusy(false));
  }, [load]);
  const perform = async (action, success = '') => {
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (error) { setError(error.message); } finally { setBusy(false); }
  };
  const save = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/transport/vehicles${editing ? `/${editing._id}` : ''}`, {
        method: editing ? 'PATCH' : 'POST', body: { ...form, ...(editing ? { revision: editing.__v } : {}) }
      });
      setEditing(null); setForm({ ...emptyVehicle }); await load(vehicles?.page || 1, roster?.page || 1);
    }, 'Vehicle and route saved.');
  };
  const edit = record => {
    setEditing(record); setAllocating(null);
    setForm(Object.fromEntries(Object.keys(emptyVehicle).map(key => [key, record[key] ?? emptyVehicle[key]])));
  };
  const remove = record => {
    if (!window.confirm(`Delete unused vehicle ${record.registration}? Previously allocated vehicles must be archived instead.`)) return;
    perform(async () => {
      await schoolRequest(`/api/transport/vehicles/${record._id}`, { method: 'DELETE', body: { revision: record.__v } });
      setEditing(null); setAllocating(null); setForm({ ...emptyVehicle }); await load();
    }, 'Unused vehicle deleted.');
  };
  const allocate = event => {
    event.preventDefault();
    perform(async () => {
      await schoolRequest(`/api/transport/vehicles/${allocating._id}/allocations${editingAllocation ? `/${editingAllocation}` : ''}`, { method: editingAllocation ? 'PATCH' : 'POST', body: {
        revision: allocating.__v, ...(!editingAllocation ? { studentEmail: allocationForm.studentEmail } : {}), pickupStopId: allocationForm.pickupStopId,
        dropStopId: allocationForm.dropStopId, monthlyFeeMinor: Math.round(Number(allocationForm.monthlyFee) * 10 ** currencyDigits(allocating.currency))
      } });
      setAllocating(null); await load(vehicles?.page || 1, roster?.page || 1);
    }, 'Student transport allocation saved.');
  };
  const editAllocation = record => perform(async () => {
    const data = await schoolRequest(`/api/transport/vehicles/${record.vehicleId}`);
    if (data.record.__v !== record.revision) throw new Error('Allocation changed. Refresh transport before editing');
    setEditing(null); setForm({ ...emptyVehicle }); setAllocating(data.record); setEditingAllocation(record.allocation.studentId);
    setAllocationForm({ studentEmail: record.student.email, pickupStopId: record.allocation.pickupStopId,
      dropStopId: record.allocation.dropStopId, monthlyFee: String(record.allocation.monthlyFeeMinor / 10 ** currencyDigits(record.currency)) });
  });
  const updateStop = (index, key, value) => setForm({ ...form, stops: form.stops.map((stop, position) => position === index ? { ...stop, [key]: value } : stop) });
  return <section className="school-transport">
    <h2>School transport</h2>
    <p>One current route per vehicle and one active vehicle per student. Monthly transport amounts are configured charges, not paid invoices or receipts.</p>
    {error && <p className="school-message error" role="alert">{error}</p>}
    {message && <p className="school-message" role="status">{message}</p>}
    <fieldset disabled={busy} className="school-request-fields">
      <div className="school-module-tabs"><button onClick={() => perform(async () => {
        setEditing(null); setAllocating(null); setForm({ ...emptyVehicle }); await load(vehicles?.page || 1, roster?.page || 1);
      })}>Refresh transport</button>
        {admin && vehicleFilter && <button onClick={() => { setRoster(null); setVehicleFilter(''); }}>Show all vehicle rosters</button>}
      </div>
      {role === 'parent' && <div className="school-form"><label>Transport child<select value={studentId} onChange={event => { setRoster(null); setStudentId(event.target.value); }}><option value="">Select verified child</option>{students.map(child => <option key={child._id} value={child._id}>{child.name}</option>)}</select></label></div>}
    </fieldset>
    {admin && <form className="school-panel school-form" onSubmit={save}>
      <h3>{editing ? 'Edit or review vehicle and route' : 'Add vehicle and route'}</h3>
      <fieldset disabled={busy} className="school-request-fields">
        <label>Vehicle registration<input required maxLength={30} value={form.registration} onChange={event => setForm({ ...form, registration: event.target.value })} /></label>
        <label>Vehicle capacity<input required type="number" min="1" max="200" step="1" value={form.capacity} onChange={event => setForm({ ...form, capacity: event.target.value === '' ? '' : Number(event.target.value) })} /></label>
        <label>Driver name<input maxLength={120} value={form.driverName} onChange={event => setForm({ ...form, driverName: event.target.value })} /></label>
        <label>Driver phone<input type="tel" maxLength={40} value={form.driverPhone} onChange={event => setForm({ ...form, driverPhone: event.target.value })} /></label>
        <label>Route name<input maxLength={120} value={form.routeName} onChange={event => setForm({ ...form, routeName: event.target.value })} /></label>
        <label>Transport currency<select value={form.currency} onChange={event => setForm({ ...form, currency: event.target.value })}>{schoolCurrencies.map(currency => <option key={currency} value={currency}>{currency}</option>)}</select></label>
        <label>Vehicle status<select value={form.status} onChange={event => setForm({ ...form, status: event.target.value })}><option value="active">active</option><option value="archived">archived</option></select></label>
        <p>Complete driver, telephone, route and stops before allocation. Pickup/drop times use the school timezone and must be within the same day.</p>
        {form.stops.map((stop, index) => <fieldset key={stop._id || index}><legend>Stop {index + 1}</legend><div className="school-form">
          <label>Stop {index + 1} name<input required maxLength={120} value={stop.name} onChange={event => updateStop(index, 'name', event.target.value)} /></label>
          <div className="school-form-row">
            <label>Stop {index + 1} pickup time<input required type="time" value={stop.pickupTime} onChange={event => updateStop(index, 'pickupTime', event.target.value)} /></label>
            <label>Stop {index + 1} drop time<input required type="time" value={stop.dropTime} onChange={event => updateStop(index, 'dropTime', event.target.value)} /></label>
          </div>
          <button type="button" onClick={() => setForm({ ...form, stops: form.stops.filter((_, position) => position !== index) })}>Remove stop {index + 1}</button>
        </div></fieldset>)}
        <button type="button" disabled={form.stops.length >= 50} onClick={() => setForm({ ...form, stops: [...form.stops, { name: '', pickupTime: '', dropTime: '' }] })}>Add transport stop</button>
        <button className="school-primary">Save vehicle and route</button>
        {editing && <button type="button" onClick={() => { setEditing(null); setForm({ ...emptyVehicle }); }}>Cancel vehicle editing</button>}
      </fieldset>
    </form>}
    {admin && allocating && <form className="school-panel school-form" onSubmit={allocate}>
      <h3>{editingAllocation ? 'Edit allocation' : 'Allocate student'}: {allocating.registration} / {allocating.routeName}</h3>
      <fieldset disabled={busy} className="school-request-fields">
        <label>Transport student school email<input required readOnly={Boolean(editingAllocation)} type="email" maxLength={254} value={allocationForm.studentEmail} onChange={event => setAllocationForm({ ...allocationForm, studentEmail: event.target.value })} /></label>
        {['pickup', 'drop'].map(kind => <label key={kind}>{kind === 'pickup' ? 'Pickup stop' : 'Drop stop'}<select required value={allocationForm[`${kind}StopId`]} onChange={event => setAllocationForm({ ...allocationForm, [`${kind}StopId`]: event.target.value })}><option value="">Select a stop</option>{allocating.stops.map(stop => <option key={stop._id} value={stop._id}>{stop.name} ({stop[`${kind}Time`]})</option>)}</select></label>)}
        <label>Monthly transport fee ({allocating.currency})<input required type="number" min="0" max={100000000 / 10 ** currencyDigits(allocating.currency)} step={1 / 10 ** currencyDigits(allocating.currency)} value={allocationForm.monthlyFee} onChange={event => setAllocationForm({ ...allocationForm, monthlyFee: event.target.value })} /></label>
        <button className="school-primary">Confirm transport allocation</button><button type="button" onClick={() => setAllocating(null)}>Cancel transport allocation</button>
      </fieldset>
    </form>}
    {busy && <p>Loading transport...</p>}
    {vehicles?.legacyRoutes > 0 && <p role="status">{vehicles.legacyRoutes} older separate route records need administrator reconciliation; they are not published or automatically migrated.</p>}
    {vehicles && <>
      <h3>Vehicle directory</h3>
      {!vehicles.records.length && <p>No vehicles saved.</p>}
      <WorkspaceTable label="Vehicles and routes"><thead><tr>{['Registration', 'Driver', 'Route / stops', 'Seats available', 'Status', 'Actions'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>
        {vehicles.records.map(record => <tr key={record._id}><td>{record.registration}</td><td>{record.driverName}<br />{record.driverPhone}</td><td>{record.routeName}{record.stops?.map(stop => <p key={stop._id}>{stop.name}: {stop.pickupTime} / {stop.dropTime}</p>)}</td>
          <td>{record.requiresReview ? 'Review required' : `${record.availableSeats} / ${record.capacity}`}</td><td>{record.status || 'Review required'}</td>
          <td><button disabled={busy} onClick={() => edit(record)}>Edit vehicle</button><button disabled={busy} onClick={() => remove(record)}>Delete vehicle</button>
            <button disabled={busy || record.requiresReview} onClick={() => { setRoster(null); setVehicleFilter(record._id); }}>View vehicle roster</button>
            <button disabled={busy || record.requiresReview || record.status !== 'active' || !record.availableSeats || !record.driverName || !record.driverPhone || !record.routeName || !record.stops.length} onClick={() => { setAllocating(record); setEditingAllocation(''); setEditing(null); setForm({ ...emptyVehicle }); setAllocationForm({ ...emptyAllocation }); }}>Allocate student</button>
          </td></tr>)}
      </tbody></WorkspaceTable>
      <div className="school-module-tabs"><button disabled={busy || vehicles.page <= 1} onClick={() => perform(() => load(vehicles.page - 1, roster?.page || 1))}>Previous vehicle page</button><span>Vehicle page {vehicles.page} of {vehicles.totalPages}</span><button disabled={busy || vehicles.page >= vehicles.totalPages} onClick={() => perform(() => load(vehicles.page + 1, roster?.page || 1))}>Next vehicle page</button></div>
    </>}
    {roster && <>
      <h3>{admin ? 'Current transport roster' : 'My transport allocation'}</h3>
      <p>{roster.total} current allocation(s). Pickup/drop times: {roster.timeZone}.</p>
      {!roster.records.length && <p>No saved transport allocations match this selection.</p>}
      <WorkspaceTable label="Transport allocations"><thead><tr>{['Student', 'Vehicle / route', 'Driver contact', 'Pickup', 'Drop', 'Monthly configured fee'].map(label => <th key={label}>{label}</th>)}{admin && <th>Action</th>}</tr></thead><tbody>
        {roster.records.map(record => <tr key={`${record.vehicleId}-${record.allocation.studentId}`}>
          <td>{record.student?.name || 'Unavailable student'}<br />{record.student?.email}</td><td>{record.registration}<br />{record.routeName}</td><td>{record.driverName}<br />{record.driverPhone}</td>
          <td>{record.pickup?.name} {record.pickup?.pickupTime}</td><td>{record.drop?.name} {record.drop?.dropTime}</td><td>{formatMinorMoney(record.allocation.monthlyFeeMinor, record.currency)}</td>
          {admin && <td><button disabled={busy || !record.student} onClick={() => editAllocation(record)}>Edit transport allocation</button><button disabled={busy} onClick={() => {
            if (!window.confirm('Remove this student transport allocation? This frees the seat; it does not refund any payments.')) return;
            perform(async () => {
              await schoolRequest(`/api/transport/vehicles/${record.vehicleId}/allocations/${record.allocation.studentId}`, { method: 'DELETE', body: { revision: record.revision } });
              setEditing(null); setAllocating(null); setForm({ ...emptyVehicle }); await load(vehicles?.page || 1, roster.page);
            }, 'Transport allocation removed. Seat released.');
          }}>Remove transport allocation</button></td>}
        </tr>)}
      </tbody></WorkspaceTable>
      <div className="school-module-tabs"><button disabled={busy || roster.page <= 1} onClick={() => perform(() => load(vehicles?.page || 1, roster.page - 1))}>Previous roster page</button><span>Roster page {roster.page} of {roster.totalPages}</span><button disabled={busy || roster.page >= roster.totalPages} onClick={() => perform(() => load(vehicles?.page || 1, roster.page + 1))}>Next roster page</button></div>
    </>}
  </section>;
}
