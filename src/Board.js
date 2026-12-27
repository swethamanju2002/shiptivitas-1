import React from 'react';
import Dragula from 'dragula';
import 'dragula/dist/dragula.css';
import Swimlane from './Swimlane';
import './Board.css';

const API_URL = 'http://localhost:3001/api/v1/clients';

const STATUS_BY_LANE = {
  backlog: 'backlog',
  inProgress: 'in-progress',
  complete: 'complete',
};

const groupClients = (list) => {
  const lane = (status) =>
    list
      .filter(c => c.status === status)
      .sort((a, b) => a.priority - b.priority);
  return {
    backlog: lane('backlog'),
    inProgress: lane('in-progress'),
    complete: lane('complete'),
  };
};

export default class Board extends React.Component {
  constructor(props) {
    super(props);
    this.state = {
      clients: { backlog: [], inProgress: [], complete: [] },
    };
    this.swimlanes = {
      backlog: React.createRef(),
      inProgress: React.createRef(),
      complete: React.createRef(),
    };
  }

  componentDidMount() {
    this.loadClients();

    this.drake = Dragula([
      this.swimlanes.backlog.current,
      this.swimlanes.inProgress.current,
      this.swimlanes.complete.current,
    ]);

    this.drake.on('drop', (el, target, source, sibling) => {
      // Undo Dragula's DOM move; React re-renders from state
      this.drake.cancel(true);
      this.moveCard(
        el.getAttribute('data-id'),
        this.getLaneKey(source),
        this.getLaneKey(target),
        sibling ? sibling.getAttribute('data-id') : null
      );
    });
  }

  componentWillUnmount() {
    if (this.drake) this.drake.destroy();
  }

  async loadClients() {
    try {
      const res = await fetch(API_URL);
      const list = await res.json();
      return this.setState({ clients: groupClients(list) });
    } catch (err) {
      return console.error('Failed to load clients', err);
    }
  }

  getLaneKey(container) {
    return Object.keys(this.swimlanes).find(
      key => this.swimlanes[key].current === container
    );
  }

  moveCard(id, fromLane, toLane, siblingId) {
    if (!fromLane || !toLane) return;
    const { clients } = this.state;
    const sameId = c => String(c.id) === String(id);

    const card = clients[fromLane].find(sameId);
    if (!card) return;

    const fromList = clients[fromLane].filter(c => !sameId(c));
    const toList = fromLane === toLane ? fromList : [...clients[toLane]];

    let index = siblingId
      ? toList.findIndex(c => String(c.id) === String(siblingId))
      : -1;
    if (index === -1) index = toList.length;

    const newStatus = STATUS_BY_LANE[toLane];
    const newPriority = index + 1;
    toList.splice(index, 0, { ...card, status: newStatus, priority: newPriority });

    // Optimistic update so the UI responds immediately
    this.setState({
      clients: {
        ...clients,
        [fromLane]: fromLane === toLane ? toList : fromList,
        [toLane]: toList,
      },
    });

    // Save to the backend, then sync with the server's truth
    fetch(`${API_URL}/${card.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: newStatus, priority: newPriority }),
    })
      .then(res => {
        if (!res.ok) throw new Error(`PUT failed: ${res.status}`);
        return res.json();
      })
      .then(list => this.setState({ clients: groupClients(list) }))
      .catch(err => {
        console.error(err);
        this.loadClients(); // roll back to server state
      });
  }

  renderSwimlane(name, clients, ref) {
    return <Swimlane name={name} clients={clients} dragulaRef={ref} />;
  }

  render() {
    return (
      <div className="Board">
        <div className="container-fluid">
          <div className="row">
            <div className="col-md-4">
              {this.renderSwimlane('Backlog', this.state.clients.backlog, this.swimlanes.backlog)}
            </div>
            <div className="col-md-4">
              {this.renderSwimlane('In Progress', this.state.clients.inProgress, this.swimlanes.inProgress)}
            </div>
            <div className="col-md-4">
              {this.renderSwimlane('Complete', this.state.clients.complete, this.swimlanes.complete)}
            </div>
          </div>
        </div>
      </div>
    );
  }
}