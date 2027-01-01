//! What a computer's own window can ask its node for. The app and the
//! development bridge (examples/bridge.rs) both come through here.

use std::sync::Arc;

use serde::Deserialize;

use crate::booth::Command;
use crate::churchsuite::Keys;
use crate::gear::{GearAct, GearSetup};
use crate::model::Station;
use crate::node::Node;

#[derive(Debug, Deserialize)]
#[serde(tag = "ask", rename_all = "snake_case")]
pub enum Ask {
    Do { cmd: Command },
    StartBooth,
    Join { address: String, code: String },
    Leave,
    SetMe { station: Option<Station>, person: String },
    TakeOver,
    HandOver { device: String },
    NewCode,
    AnswerPhone { number: String, yes: bool },
    RemovePhone { id: String },
    ConnectChurchsuite { id: String, secret: String },
    RefreshPlan,
    ChoosePlan { id: i64 },
    Gear { act: GearAct },
    GearSetup { setup: GearSetup },
    /// Lists this computer's sound inputs in its view.
    FindInputs,
    /// Lists the cameras NDI can see, in this computer's view.
    FindPictures,
    /// Fetches the speech model for following the singing.
    GetModel,
    /// A real sound meter next to the microphone shows this.
    LineUp { reads: f32 },
}

pub async fn ask(node: &Arc<Node>, ask: Ask) -> Result<(), String> {
    match ask {
        Ask::Do { cmd } => node.act(cmd).await,
        Ask::StartBooth => node.start_booth(),
        Ask::Join { address, code } => node.join(&address, &code).await,
        Ask::Leave => node.leave(),
        Ask::SetMe { station, person } => node.set_me(station, &person),
        Ask::TakeOver => node.take_over(),
        Ask::HandOver { device } => node.hand_over(&device).await,
        Ask::NewCode => node.new_code(),
        Ask::AnswerPhone { number, yes } => node.answer_phone(&number, yes),
        Ask::RemovePhone { id } => node.remove_phone(&id),
        Ask::ConnectChurchsuite { id, secret } => node.connect_churchsuite(Keys { id, secret }).await,
        Ask::RefreshPlan => {
            node.refresh_plan();
            Ok(())
        }
        Ask::ChoosePlan { id } => node.choose_plan(id),
        Ask::Gear { act } => node.work_gear(act).await,
        Ask::GearSetup { setup } => node.set_gear(setup),
        Ask::FindInputs => node.find_inputs().await,
        Ask::FindPictures => node.find_pictures().await,
        Ask::GetModel => node.get_model().await,
        Ask::LineUp { reads } => node.line_up(reads),
    }
}
